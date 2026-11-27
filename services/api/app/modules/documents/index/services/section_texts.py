"""按节取原文: 出题、编程题、知识点图谱、学习一轮都要「这些节 + 它们的文字」, 统一在这里读.

一节 = 规范文本 (document_texts) 里的一段 [char_start, char_end) (见 index/repositories/sections.py).
读法只有一种, 所以只写一处:
  1. 每份文档的规范文本只读一次 (一份文档有 5-12 节, 不能每节读一遍)
  2. 可以给 max_chars: 先按字数截短 [char_start, char_start + max_chars), 再去掉首尾空白
  3. 去掉开头空白时记下挪了几个字 (text_start): 模型给的出处要换算回原文的位置, 差一个字就标错地方

挑哪些节 (只要处理完的文档、随机挑、均匀挑、最多几节、太短不要) 留给调用的地方: 每处的规矩不一样.
"""

from collections.abc import Collection, Sequence

from app.core.db import Database
from app.modules.documents.index.repositories import sections as sections_repo
from app.modules.documents.index.repositories import texts as texts_repo
from app.modules.documents.repositories import documents as doc_repo
from app.modules.documents.schemas import Section, SectionText


async def ready_sections(
    db: Database, kb_id: str, doc_ids: Collection[str] | None = None
) -> list[Section]:
    """处理完成 (ready) 的文档的节, 按文档、序号排. doc_ids: 只要这几份 (None = 知识库里全部)."""
    ready = {d.id for d in await doc_repo.list_by_kb(db, kb_id) if d.status == "ready"}
    if doc_ids is not None:
        ready &= set(doc_ids)
    return [s for s in await sections_repo.list_for(db, kb_id) if s.doc_id in ready]


async def read_section_texts(
    db: Database, sections: Sequence[Section], max_chars: int | None = None
) -> list[SectionText]:
    """给已经挑好的节配上文字, 顺序不变. 文档的规范文本没有了 (正在删): 文字是空串, 调用方自己决定要不要."""
    full: dict[str, str] = {}
    out = []
    for s in sections:
        if s.doc_id not in full:
            parsed = await texts_repo.get(db, s.doc_id)
            full[s.doc_id] = parsed.text if parsed else ""
        end = s.char_end if max_chars is None else min(s.char_end, s.char_start + max_chars)
        raw = full[s.doc_id][s.char_start : end]
        text = raw.strip()
        out.append(
            SectionText(
                doc_id=s.doc_id,
                section_id=s.section_id,
                title=s.title,
                char_start=s.char_start,
                char_end=end,
                text=text,
                text_start=s.char_start + len(raw) - len(raw.lstrip()),
            )
        )
    return out


async def section_texts(
    db: Database,
    kb_id: str,
    doc_ids: Collection[str] | None = None,
    max_chars: int | None = None,
) -> list[SectionText]:
    """处理完成的文档的各节和文字 (ready_sections + read_section_texts)."""
    return await read_section_texts(db, await ready_sections(db, kb_id, doc_ids), max_chars)
