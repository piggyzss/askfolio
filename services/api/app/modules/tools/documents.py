"""四个查资料的工具. 只用 documents / knowledge_bases 两个模块的公开函数 (api.py).

search(query, doc_ids?)          按意思检索, 返回几段原文. 定位具体内容; 可以只在某几篇里查
list_documents()                 知识库里有哪些文档. 不知道该去哪篇找时用
get_outline(doc_id)              一篇文档的目录 (章节标题). 想知道一篇讲了哪些部分时用
read_section(doc_id, section_id) 读某一节的全文. 检索到的片段太零碎时用
"""

from pydantic import BaseModel, Field

from app.modules.documents import api as documents
from app.modules.tools.base import Evidence, ToolContext, ToolError, ToolOutput, ToolSpec

# 读一节最多给模型多少字: 太长的节只给开头 (模型可以再按小标题去搜)
SECTION_MAX_CHARS = 6000


class SearchArgs(BaseModel):
    query: str = Field(
        min_length=1,
        max_length=300,
        description="What to look for, in the words the documents would likely use.",
    )
    doc_ids: list[str] | None = Field(
        default=None, description="Only search these documents (ids from list_documents)."
    )


async def search(ctx: ToolContext, args: SearchArgs) -> ToolOutput:
    # 先在整个知识库里检索, 再按 doc_ids 过滤: 简单, 召回会少一点 (被别的文档挤掉的段落找不回来).
    # 以后做「子 Agent 一篇一篇查」时, 把过滤下推到检索的查询里
    context = await documents.retrieve(ctx.db, ctx.owner_id, ctx.kb_id, args.query)
    pairs = list(zip(context.sources, context.texts, strict=True))
    if args.doc_ids:
        wanted = set(args.doc_ids)
        pairs = [(s, t) for s, t in pairs if s.doc_id in wanted]
    evidence = [Evidence(s.doc_id, s.filename, s.char_start, s.char_end, text) for s, text in pairs]
    docs = len({e.doc_id for e in evidence})
    if not evidence:
        return ToolOutput(text="No passages matched. Try other wording.", summary="nothing found")
    return ToolOutput(
        text=f"Found {len(evidence)} passages in {docs} documents.",
        evidence=evidence,
        summary=f"{len(evidence)} passages · {docs} docs",
    )


class NoArgs(BaseModel):
    pass


async def list_documents(ctx: ToolContext, _args: NoArgs) -> ToolOutput:
    docs = [d for d in await documents.list_by_kb(ctx.db, ctx.kb_id) if d.status == "ready"]
    lines = [f"- {d.id}: {d.filename}" for d in docs]
    return ToolOutput(
        text="Documents (id: filename):\n" + "\n".join(lines) if lines else "No documents.",
        summary=f"{len(docs)} docs",
    )


class OutlineArgs(BaseModel):
    doc_id: str = Field(min_length=1, description="Document id from list_documents or search.")


async def _filename(ctx: ToolContext, doc_id: str) -> str:
    """这份文档在这个知识库里吗 (检索结果里的 id 也可能被模型抄错). 不在 → ToolError."""
    for d in await documents.list_by_kb(ctx.db, ctx.kb_id):
        if d.id == doc_id and d.status == "ready":
            return d.filename
    raise ToolError(f"no ready document {doc_id!r} in this knowledge base; call list_documents")


async def get_outline(ctx: ToolContext, args: OutlineArgs) -> ToolOutput:
    filename = await _filename(ctx, args.doc_id)
    sections = await documents.list_sections(ctx.db, ctx.kb_id, doc_id=args.doc_id)
    lines = [
        f"- {documents.make_section_id(args.doc_id, s['seq'])}: {s.get('title') or '(untitled)'}"
        for s in sections
    ]
    return ToolOutput(
        text=f"Outline of {filename} (section_id: title):\n" + "\n".join(lines)
        if lines
        else f"{filename} has no sections.",
        summary=f"{len(lines)} sections",
    )


class SectionArgs(BaseModel):
    doc_id: str = Field(min_length=1, description="Document id.")
    section_id: str = Field(min_length=1, description="Section id from get_outline.")


async def read_section(ctx: ToolContext, args: SectionArgs) -> ToolOutput:
    filename = await _filename(ctx, args.doc_id)
    doc_id, part = documents.split_section_id(args.section_id)
    if doc_id != args.doc_id or not part.isdecimal():
        raise ToolError(f"bad section id {args.section_id!r}; use one from get_outline")
    rows = await documents.list_sections(ctx.db, ctx.kb_id, doc_id=doc_id, seq=int(part))
    parsed = await documents.get_text(ctx.db, doc_id)
    if not rows or parsed is None:
        raise ToolError(f"section {args.section_id!r} not found; use one from get_outline")
    row = rows[0]
    start = int(row["char_start"])
    end = min(int(row["char_end"]), start + SECTION_MAX_CHARS)
    title = str(row.get("title") or "")
    evidence = Evidence(doc_id, filename, start, end, parsed.text[start:end], where=title)
    cut = " (only the beginning: the section is long)" if end < int(row["char_end"]) else ""
    return ToolOutput(text=f"Read section {title or args.section_id}{cut}.", evidence=[evidence])


SEARCH = ToolSpec(
    "search",
    "Search the knowledge base by meaning and get the most relevant passages. Use it to find "
    "specific facts; rephrase and search again if the first try misses. Optionally restrict to "
    "some documents with doc_ids.",
    SearchArgs,
    search,
)
LIST_DOCUMENTS = ToolSpec(
    "list_documents",
    "List the documents in the knowledge base (id and filename). Use it when you don't know "
    "which document covers a topic.",
    NoArgs,
    list_documents,
)
GET_OUTLINE = ToolSpec(
    "get_outline",
    "Get the table of contents of one document (section ids and titles). Use it to see what a "
    "document covers before reading a section.",
    OutlineArgs,
    get_outline,
)
READ_SECTION = ToolSpec(
    "read_section",
    "Read the full text of one section. Use it when search results are too fragmented to answer, "
    "for example for a whole process, a list of states or a table.",
    SectionArgs,
    read_section,
)
