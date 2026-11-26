"""建议问题: 每份文档几道 (document_suggestions 集合). Ask 里没提问时显示, 点一下填进提问框.

    { _id: doc_id, kb_id, questions: ["…", "…"], created_at }

派生数据: 文档索引时生成 (app/modules/documents/index/services/suggestions.py), 重新索引就覆盖, 删文档 / 删知识库时硬删.
知识库级共享: 所有能读这个知识库的人看到的一样.
"""

from collections.abc import Sequence
from datetime import datetime

from app.core.db import Database, MongoDoc

COLLECTION = "document_suggestions"


async def replace_for_document(
    db: Database, doc_id: str, kb_id: str, questions: Sequence[str], now: datetime
) -> None:
    await db[COLLECTION].replace_one(
        {"_id": doc_id},
        {"_id": doc_id, "kb_id": kb_id, "questions": list(questions), "created_at": now},
        upsert=True,
    )


async def list_for_kb(db: Database, kb_id: str) -> list[MongoDoc]:
    """一个知识库里每份文档的建议问题, 新的文档在前."""
    cursor = db[COLLECTION].find({"kb_id": kb_id}).sort("created_at", -1)
    return await cursor.to_list(None)


async def delete_by_docs(db: Database, doc_ids: list[str]) -> None:
    if doc_ids:
        await db[COLLECTION].delete_many({"_id": {"$in": doc_ids}})


async def ensure_indexes(db: Database) -> None:
    await db[COLLECTION].create_index([("kb_id", 1), ("created_at", -1)])
