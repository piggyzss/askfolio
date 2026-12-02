"""作答记录: 每答完一道题记一条 (learn_answers 集合). 用户级数据, 各人一份.

    { owner_id, kb_id, doc_id, section_id: "文档 id:节的序号", round_id, question_id,
      kind: "choice" | "explain" | "card", prompt, right: true, followed_up: false,
      explanation, sources: [...], answered_at }

一轮的作答本来就在存档器里 (State 的 results), 但存档是按轮存的, 不能按 "某人某一节" 查.
章节的软状态 (app/modules/learn/graph/progress.py), 章节抽屉里的 "答过的题" 都要按节查, 所以另存一份.
题目, 讲解, 出处一起存: 存档 30 天后会过期, 答过的题要能一直看.

删文档 / 删知识库时一起删 (原文没了, 讲解和出处里的原文片段也不该留).
"""

from collections.abc import Sequence
from datetime import datetime

from app.core.db import Database, MongoDoc

COLLECTION = "learn_answers"


async def add_many(db: Database, rows: Sequence[MongoDoc]) -> None:
    if rows:
        await db[COLLECTION].insert_many(list(rows))


async def for_kb(db: Database, owner_id: str, kb_id: str) -> list[MongoDoc]:
    """一个人在一个知识库里的全部作答, 只取算软状态要的字段."""
    cursor = db[COLLECTION].find(
        {"owner_id": owner_id, "kb_id": kb_id},
        {"_id": 0, "section_id": 1, "round_id": 1, "right": 1, "answered_at": 1},
    )
    return await cursor.to_list(None)


async def for_section(
    db: Database, owner_id: str, kb_id: str, section_id: str, limit: int = 30
) -> list[MongoDoc]:
    """一个人在某一节答过的题, 最近的在前 (章节抽屉 "答过的题")."""
    cursor = db[COLLECTION].find(
        {"owner_id": owner_id, "kb_id": kb_id, "section_id": section_id}, {"_id": 0}
    )
    return await cursor.sort("answered_at", -1).limit(limit).to_list(None)


async def for_report(db: Database, owner_id: str, kb_id: str) -> list[MongoDoc]:
    """学习报告要的: 每道题的节, 对错, 时间; 答错的题还要题目和出处 (报告里「最近答错的一道」)."""
    cursor = db[COLLECTION].find(
        {"owner_id": owner_id, "kb_id": kb_id},
        {"_id": 0, "section_id": 1, "right": 1, "answered_at": 1, "prompt": 1, "sources": 1},
    )
    return await cursor.sort("answered_at", 1).to_list(None)


async def since(db: Database, owner_id: str, after: datetime, limit: int = 60) -> list[MongoDoc]:
    """一个人在 after 之后的作答, 新的在前 (记忆的后台整理用: 从里面看出反复错的地方)."""
    cursor = (
        db[COLLECTION]
        .find(
            {"owner_id": owner_id, "answered_at": {"$gt": after}},
            {"_id": 0, "kb_id": 1, "kind": 1, "prompt": 1, "right": 1, "answered_at": 1},
        )
        .sort("answered_at", -1)
        .limit(limit)
    )
    return await cursor.to_list(None)


async def owners_since(db: Database, after: datetime) -> list[str]:
    """after 之后作答过的人 (记忆的后台整理只处理有新动静的人)."""
    return [str(x) for x in await db[COLLECTION].distinct("owner_id", {"answered_at": {"$gt": after}})]


async def delete_for_docs(db: Database, doc_ids: list[str]) -> None:
    if doc_ids:
        await db[COLLECTION].delete_many({"doc_id": {"$in": doc_ids}})


async def delete_for_kb(db: Database, kb_id: str) -> None:
    await db[COLLECTION].delete_many({"kb_id": kb_id})


async def ensure_indexes(db: Database) -> None:
    await db[COLLECTION].create_index(
        [("owner_id", 1), ("kb_id", 1), ("section_id", 1), ("answered_at", -1)]
    )
    await db[COLLECTION].create_index("doc_id")  # 删文档时


async def for_owner(db: Database, owner_id: str) -> list[MongoDoc]:
    """一个人在所有知识库里的作答, 只取算软状态和里程碑要的字段 (里程碑: 一共答了几道, 掌握了几节)."""
    cursor = db[COLLECTION].find(
        {"owner_id": owner_id},
        {"_id": 0, "doc_id": 1, "section_id": 1, "round_id": 1, "right": 1, "answered_at": 1},
    )
    return await cursor.to_list(None)
