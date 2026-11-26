"""每日计划 (daily_plans 集合): 每人每天一条, 记着后台 Agent 跑到了哪一步.

    { _id: "用户 id:YYYY-MM-DD", user_id, date, steps_done: ["memory", "plan", "message"],
      due_total, by_kb: [{kb_id, name, due}], message, updated_at }

steps_done 是这一天的「进度」: 同一天再跑, 做完的步骤跳过 (幂等); 中途失败, 下次从失败的那一步接着做.
旧的计划留着没有用: 30 天后由 TTL 索引删掉. 注销账号时一起删.
"""

from datetime import datetime
from typing import Any

from app.core.db import Database, MongoDoc

COLLECTION = "daily_plans"


def plan_id(user_id: str, date: str) -> str:
    return f"{user_id}:{date}"


async def get(db: Database, user_id: str, date: str) -> dict[str, Any] | None:
    return await db[COLLECTION].find_one({"_id": plan_id(user_id, date)})


async def save_step(
    db: Database, user_id: str, date: str, step: str, fields: MongoDoc, now: datetime
) -> None:
    await db[COLLECTION].update_one(
        {"_id": plan_id(user_id, date)},
        {
            "$set": {**fields, "user_id": user_id, "date": date, "updated_at": now},
            "$addToSet": {"steps_done": step},
        },
        upsert=True,
    )


async def reset(db: Database, user_id: str, date: str) -> None:
    """「刷新」: 今天的进度清掉, 三步重新做."""
    await db[COLLECTION].update_one({"_id": plan_id(user_id, date)}, {"$set": {"steps_done": []}})


async def ensure_indexes(db: Database) -> None:
    await db[COLLECTION].create_index("updated_at", expireAfterSeconds=30 * 24 * 3600)
    await db[COLLECTION].create_index("user_id")
