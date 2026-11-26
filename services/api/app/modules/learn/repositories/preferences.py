"""学习的题型设置: 每个人在每个知识库里各一份 (learn_preferences 集合).

    { _id: "github:1:kb_id", owner_id, kb_id, updated_at,
      preference: "auto" | "quick" | "explain" | "cards" }

为什么按 "人 + 知识库" 存: 设置的入口在每个知识库的 Learn 标签里,
用户会理解成 "这个知识库用这种题型";
不同的资料适合的题型也不一样 (术语多的适合闪卡, 讲原理的适合用自己的话讲).
不存在知识库上: 公开的知识库别人也能练, 每个人的偏好各是各的.
没设过就是 auto. 删知识库时一起删.
"""

from datetime import datetime
from typing import Literal, cast

from app.core.db import Database

COLLECTION = "learn_preferences"
Preference = Literal["auto", "quick", "explain", "cards"]


def _id(owner_id: str, kb_id: str) -> str:
    return f"{owner_id}:{kb_id}"


async def get(db: Database, owner_id: str, kb_id: str) -> Preference:
    doc = await db[COLLECTION].find_one({"_id": _id(owner_id, kb_id)}, {"preference": 1})
    return cast(Preference, doc["preference"]) if doc else "auto"


async def set(
    db: Database, owner_id: str, kb_id: str, preference: Preference, now: datetime
) -> None:
    await db[COLLECTION].update_one(
        {"_id": _id(owner_id, kb_id)},
        {
            "$set": {
                "owner_id": owner_id,
                "kb_id": kb_id,
                "preference": preference,
                "updated_at": now,
            }
        },
        upsert=True,
    )


async def delete_for_kb(db: Database, kb_id: str) -> None:
    await db[COLLECTION].delete_many({"kb_id": kb_id})


async def ensure_indexes(db: Database) -> None:
    await db[COLLECTION].create_index("kb_id")  # 删知识库时
