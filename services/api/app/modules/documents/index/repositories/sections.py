"""章节: 每份文档分成的 5-12 节 (document_sections 集合). 学习按节出题, 以后的目录, 进度也按节.

    { doc_id, kb_id, seq: 0, title: "Custom hooks", char_start: 0, char_end: 2310,
      method: "headings" | "model" | "even" | "whole" }

一节就是规范文本 (document_texts) 里的一段 [char_start, char_end); 所有节首尾相接, 覆盖全文.
和块一样是**派生数据**: 索引时算出来, 重新索引就覆盖, 删文档时硬删 (见 chunks.py 的建模决策).
知识库级共享: 和谁在看无关. 各人的掌握程度另外算, 不存在这里.

section_id (学习里用) = "文档 id:节的序号".
拼和拆都用下面两个函数, 格式只写在这一处.
"""

from collections.abc import Sequence

from pymongo import ReplaceOne

from app.core.db import Database, MongoDoc
from app.modules.documents.schemas import Document, Section
from app.rag.sections import Method, SectionSpan

COLLECTION = "document_sections"


def make_section_id(doc_id: str, part: str | int) -> str:
    return f"{doc_id}:{part}"


def split_section_id(section_id: str) -> tuple[str, str]:
    """section_id → (文档 id, 节的部分: "3" 或 "p3"); 格式不对时第二项是空串"""
    doc_id, _, part = section_id.partition(":")
    return doc_id, part


async def replace_for_document(
    db: Database, document: Document, spans: Sequence[SectionSpan], method: Method
) -> None:
    """覆盖写一份文档的全部节 (索引任务可能跑不止一次, 结果要一样).

    按 (doc_id, seq) 覆盖, 再删掉序号超出这次节数的旧节.
    和块的写法一样 (chunks.replace_for_document).
    不用 "先删后插": 两个写入方同时在写 (租约过期后两个 worker 同时在索引同一份文档),
    后插的会撞唯一索引失败; 中间那一刻读的人还会看到 "这份文档没有节".
    """
    if spans:
        await db[COLLECTION].bulk_write(
            [
                ReplaceOne(
                    {"doc_id": document.id, "seq": s.seq},
                    {
                        "doc_id": document.id,
                        "kb_id": document.kb_id,
                        "seq": s.seq,
                        "title": s.title,
                        "char_start": s.char_start,
                        "char_end": s.char_end,
                        "method": method,
                    },
                    upsert=True,
                )
                for s in spans
            ],
            ordered=False,
        )
    await db[COLLECTION].delete_many({"doc_id": document.id, "seq": {"$gte": len(spans)}})


def _to_section(doc: MongoDoc) -> Section:
    doc_id, seq = str(doc["doc_id"]), int(doc["seq"])
    return Section(
        doc_id=doc_id,
        seq=seq,
        section_id=make_section_id(doc_id, seq),
        title=str(doc.get("title") or ""),
        char_start=int(doc["char_start"]),
        char_end=int(doc["char_end"]),
    )


async def list_for(
    db: Database, kb_id: str, *, doc_id: str | None = None, seq: int | None = None
) -> list[Section]:
    """一个知识库的节 (可以只要某份文档, 或某一节), 按文档, 序号排."""
    query: MongoDoc = {"kb_id": kb_id}
    if doc_id is not None:
        query["doc_id"] = doc_id
    if seq is not None:
        query["seq"] = seq
    cursor = db[COLLECTION].find(query, {"_id": 0})
    return [_to_section(d) for d in await cursor.sort([("doc_id", 1), ("seq", 1)]).to_list(None)]


async def delete_by_docs(db: Database, doc_ids: list[str]) -> None:
    if doc_ids:
        await db[COLLECTION].delete_many({"doc_id": {"$in": doc_ids}})


async def ensure_indexes(db: Database) -> None:
    await db[COLLECTION].create_index([("doc_id", 1), ("seq", 1)], unique=True)
    await db[COLLECTION].create_index([("kb_id", 1), ("doc_id", 1), ("seq", 1)])
