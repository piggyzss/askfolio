"""复习卡片 (review_cards 集合): 每道答过的题一张. 用户级数据.

    { _id, owner_id, kb_id, doc_id, section_id, round_id, question_id,
      kind, prompt, choices, answer, explanation, sources, takeaway,   ← 题目的完整快照 (存档 30 天会过期)
      fsrs: {state, step, stability, difficulty, due, last_review},    ← py-fsrs 的状态
      due, reps, lapses, last_rating, created_at, updated_at }

这里只有最新状态: 每复习一次覆盖一次. 每一次的评分和时间另记在 review_logs (logs.py).
due 单独放一份 (datetime): 「到期的卡」按它查, 走索引.
(owner_id, round_id, question_id) 唯一: 同一道题只生成一张, 重复写 (中途失败后重试) 不会多.
删文档 / 删知识库时一起删 (原文没了, 题目和讲解也不该留).
"""

from datetime import datetime
from typing import Any

from pymongo.errors import DuplicateKeyError

from app.core.db import Database, MongoDoc, parse_object_id

COLLECTION = "review_cards"


async def insert(db: Database, doc: MongoDoc) -> bool:
    """新卡片. 已经有了 (重试) 返回 False."""
    try:
        await db[COLLECTION].insert_one(doc)
    except DuplicateKeyError:
        return False
    return True


async def due(db: Database, owner_id: str, kb_id: str, now: datetime, limit: int) -> list[MongoDoc]:
    cursor = (
        db[COLLECTION]
        .find({"owner_id": owner_id, "kb_id": kb_id, "due": {"$lte": now}})
        .sort("due", 1)
        .limit(limit)
    )
    return await cursor.to_list(None)


async def count_due(db: Database, owner_id: str, kb_id: str, until: datetime) -> int:
    return await db[COLLECTION].count_documents(
        {"owner_id": owner_id, "kb_id": kb_id, "due": {"$lte": until}}
    )


async def due_by_kb(db: Database, owner_id: str, until: datetime) -> dict[str, int]:
    """这个人每个知识库 until 之前到期的卡数 (每日计划用)."""
    pipeline = [
        {"$match": {"owner_id": owner_id, "due": {"$lte": until}}},
        {"$group": {"_id": "$kb_id", "n": {"$sum": 1}}},
    ]
    return {row["_id"]: row["n"] async for row in await db[COLLECTION].aggregate(pipeline)}


async def get_owned(db: Database, owner_id: str, card_id: str) -> dict[str, Any] | None:
    oid = parse_object_id(card_id)
    if oid is None:
        return None
    return await db[COLLECTION].find_one({"_id": oid, "owner_id": owner_id})


async def save_review(
    db: Database, card_id: Any, fsrs: dict[str, Any], due: datetime, rating: str, now: datetime
) -> None:
    await db[COLLECTION].update_one(
        {"_id": card_id},
        {
            "$set": {"fsrs": fsrs, "due": due, "last_rating": rating, "updated_at": now},
            "$inc": {"reps": 1, "lapses": 1 if rating == "again" else 0},
        },
    )


async def delete_for_kb(db: Database, kb_id: str) -> None:
    await db[COLLECTION].delete_many({"kb_id": kb_id})


async def delete_for_docs(db: Database, doc_ids: list[str]) -> None:
    if doc_ids:
        await db[COLLECTION].delete_many({"doc_id": {"$in": doc_ids}})


async def ensure_indexes(db: Database) -> None:
    await db[COLLECTION].create_index(
        [("owner_id", 1), ("round_id", 1), ("question_id", 1)], unique=True
    )
    await db[COLLECTION].create_index([("owner_id", 1), ("kb_id", 1), ("due", 1)])
    await db[COLLECTION].create_index("kb_id")
    await db[COLLECTION].create_index("doc_id")
