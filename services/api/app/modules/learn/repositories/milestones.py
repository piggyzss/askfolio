"""里程碑: 每人每个里程碑一条 (learn_milestones 集合). 用户级数据, 各人一份.

    { owner_id, key: "answers:100" | "days:30" | "document:<doc_id>", kind, count,
      doc_id, kb_id, round_id, stats: {answers, sections_mastered, documents, days}, reached_at }

key 上有唯一索引: 同一个里程碑只给一次 (两次交答案同时做完也只有一个插得进去).
round_id: 在哪一轮练完时达成的, 刷新收获页时按它找回来再显示一次.
stats 是达成那一刻的数字 (分享卡上印的就是它), 之后不再变.
注销账号时按 owner_id 删 (app/modules/auth/repositories/user_data.py); 删知识库 / 文档不删: 里程碑是这个人的经历.
"""

from typing import Any

from pymongo.errors import DuplicateKeyError

from app.core.db import Database, MongoDoc

COLLECTION = "learn_milestones"


async def claim(db: Database, row: dict[str, Any]) -> bool:
    """记下一个里程碑. 已经有了 (以前给过, 或者同时有人先插了) 返回 False."""
    try:
        await db[COLLECTION].insert_one(dict(row))
    except DuplicateKeyError:
        return False
    return True


async def claimed_keys(db: Database, owner_id: str) -> set[str]:
    cursor = db[COLLECTION].find({"owner_id": owner_id}, {"_id": 0, "key": 1})
    return {str(d["key"]) async for d in cursor}


async def for_round(db: Database, owner_id: str, round_id: str) -> MongoDoc | None:
    return await db[COLLECTION].find_one({"owner_id": owner_id, "round_id": round_id}, {"_id": 0})


async def ensure_indexes(db: Database) -> None:
    await db[COLLECTION].create_index([("owner_id", 1), ("key", 1)], unique=True)
    await db[COLLECTION].create_index([("owner_id", 1), ("round_id", 1)])
