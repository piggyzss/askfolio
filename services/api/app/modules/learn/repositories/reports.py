"""学习报告的快照 (learn_reports 集合): 每生成一次存一份整份报告.

存快照而不是每次现算: 报告里有模型写的点评 (每次现写要花钱, 结果也会变), 而且下一份要和上一份比
("比上次多掌握了几节"). 用户级数据, 删知识库时一起删.

    { _id, owner_id, kb_id, created_at, report: {LearnReport 的其余字段} }
"""

from typing import Any

from app.core.db import Database, MongoDoc, parse_object_id

COLLECTION = "learn_reports"


async def insert(db: Database, doc: MongoDoc) -> str:
    result = await db[COLLECTION].insert_one(doc)
    return str(result.inserted_id)


async def latest(db: Database, owner_id: str, kb_id: str) -> dict[str, Any] | None:
    return await db[COLLECTION].find_one(
        {"owner_id": owner_id, "kb_id": kb_id}, sort=[("created_at", -1)]
    )


async def get_owned(
    db: Database, owner_id: str, kb_id: str, report_id: str
) -> dict[str, Any] | None:
    """一份报告: 必须是这个人在这个知识库里的 (别人的, 不存在的, id 格式不对: 都是 None)."""
    oid = parse_object_id(report_id)
    if oid is None:
        return None
    return await db[COLLECTION].find_one({"_id": oid, "owner_id": owner_id, "kb_id": kb_id})


async def delete_for_kb(db: Database, kb_id: str) -> None:
    await db[COLLECTION].delete_many({"kb_id": kb_id})


async def ensure_indexes(db: Database) -> None:
    await db[COLLECTION].create_index([("owner_id", 1), ("kb_id", 1), ("created_at", -1)])
    await db[COLLECTION].create_index("kb_id")  # 删知识库时
