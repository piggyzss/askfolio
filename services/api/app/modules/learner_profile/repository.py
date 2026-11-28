"""learner_profiles 集合: 每人一份, _id = 用户 id. 注销账号时一起删 (auth/repositories/user_data.py)."""

from datetime import datetime
from typing import Any

from app.core.db import Database

COLLECTION = "learner_profiles"


async def get(db: Database, user_id: str) -> dict[str, Any] | None:
    return await db[COLLECTION].find_one({"_id": user_id})


async def save(db: Database, user_id: str, fields: dict[str, Any], now: datetime) -> None:
    await db[COLLECTION].update_one(
        {"_id": user_id}, {"$set": {**fields, "updated_at": now}}, upsert=True
    )


async def ensure_indexes(db: Database) -> None:
    """按 _id 查, 不用另建索引 (和其他仓库一样留着这个函数, 统一由 app/indexes.py 调)."""
    return None
