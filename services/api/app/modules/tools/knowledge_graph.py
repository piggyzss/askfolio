"""知识点图谱的两个工具 (GraphRAG, docs/ideas/agent/learner-agent.md 第 4 项):

    list_topics         各组概念的标题和摘要: 回答「这些资料讲了哪些主题」这类全局问题时先看它,
                        普通检索只能拿到几段碎片, 拼不出全貌
    concept_relations   一个概念和谁有什么关系 (是一种 / 属于 / 依赖 / 容易混淆): 回答「A 和 B 什么关系」

还没生成图谱的知识库: 工具照样能调, 结果说明「没有图谱」, 模型会改用检索.
图谱给的是结构 (概念之间的关系), 不是原文; 要引用原文, 还是用 read_section 读关系依据的那一节.
"""

from pydantic import BaseModel, Field

from app.modules.knowledge_graph import api as graph
from app.modules.tools.base import ToolContext, ToolError, ToolOutput, ToolSpec

_TYPE_WORDS = {
    "is_a": "is a kind of",
    "part_of": "is part of",
    "depends_on": "depends on",
    "confused_with": "is easily confused with",
    "related_to": "is related to",
}


class NoArgs(BaseModel):
    pass


async def list_topics(ctx: ToolContext, _args: NoArgs) -> ToolOutput:
    topics = await graph.topics(ctx.db, ctx.kb_id)
    if topics is None:
        return ToolOutput(
            text="No concept map has been built for this knowledge base. Use search instead.",
            summary="no concept map",
        )
    lines = [
        f"- {t['title']} ({t['size']} concepts): {t['summary']} "
        f"Concepts: {', '.join(t['concepts'][:12])}"
        for t in topics
    ]
    return ToolOutput(
        text="Topics in this knowledge base (from its concept map):\n" + "\n".join(lines),
        summary=f"{len(topics)} topics",
    )


class ConceptArgs(BaseModel):
    name: str = Field(
        min_length=1, max_length=80, description="Concept name, e.g. from list_topics."
    )


async def concept_relations(ctx: ToolContext, args: ConceptArgs) -> ToolOutput:
    found = await graph.concept_neighbors(ctx.db, ctx.kb_id, args.name)
    if found is None:
        raise ToolError(
            f"no concept named {args.name!r} in the concept map; call list_topics for names, "
            "or use search"
        )
    concept, rels = found
    lines = [
        f"- {r['source']} {_TYPE_WORDS.get(r['type'], r['type'])} {r['target']}"
        + (f" (section_id {r['section_id']})" if r.get("section_id") else "")
        for r in rels
    ]
    text = f"{concept['name']}: {concept['description']}\n"
    text += "Relations:\n" + "\n".join(lines) if lines else "No relations recorded."
    return ToolOutput(text=text, summary=f"{len(lines)} relations")


LIST_TOPICS = ToolSpec(
    "list_topics",
    "List the topics of the knowledge base from its concept map: groups of related concepts "
    "with a short summary each. Use it first for overview questions like 'what does this cover' "
    "or 'summarize everything'.",
    NoArgs,
    list_topics,
)
CONCEPT_RELATIONS = ToolSpec(
    "concept_relations",
    "Show how one concept relates to others (is a kind of, part of, depends on, easily confused "
    "with), with the section it comes from when there is one. Use it for questions about how things "
    "relate.",
    ConceptArgs,
    concept_relations,
)
