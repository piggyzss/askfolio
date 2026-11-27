"""学习设置: 每个人一份, 所有知识库通用 (learn_preferences 集合, _id = 用户 id).

    { _id: owner_id, owner_id, updated_at,
      preference: "auto" | "quick" | "explain" | "cards",   ← 题型
      round_length: 5 | 10 | 15 | 20,                        ← 每轮几道题
      follow_up: bool }                     ← 「用自己的话讲」漏了要点时追问一次 (11-27 加)

入口在设置页 (Preferences → Learn). 不存在知识库上: 公开的知识库别人也能练, 每个人的设置各是各的.
没设过: 题型 auto, 每轮 10 道, 追问打开.

以前 (2026-11-27 之前) 题型按 "人 + 知识库" 各存一份, 入口在每个知识库的 Learn 标签里:
    { _id: "owner_id:kb_id", owner_id, kb_id, updated_at, preference }
改成全局后不搬数据: 还没存过全局设置的人, 读的时候拿他最近改过的那一份旧设置当题型 (get 的兜底);
存过一次全局的就不再看旧的. 旧文档跟着知识库删 (delete_for_kb), 跟着账号删 (owner_id).
"""

from datetime import datetime
from typing import Literal, TypedDict, cast

from app.core.db import Database

COLLECTION = "learn_preferences"
Preference = Literal["auto", "quick", "explain", "cards"]
RoundLength = Literal[5, 10, 15, 20]
DEFAULT_ROUND_LENGTH: RoundLength = 10


class LearnSettingsDoc(TypedDict):
    preference: Preference
    round_length: RoundLength
    follow_up: bool


async def get(db: Database, owner_id: str) -> LearnSettingsDoc:
    doc = await db[COLLECTION].find_one({"_id": owner_id})
    if doc:
        return {
            "preference": cast(Preference, doc.get("preference", "auto")),
            "round_length": cast(RoundLength, doc.get("round_length", DEFAULT_ROUND_LENGTH)),
            "follow_up": bool(doc.get("follow_up", True)),
        }
    # 兜底: 以前按知识库存的, 取最近改过的那一份
    old = await db[COLLECTION].find_one(
        {"owner_id": owner_id, "kb_id": {"$exists": True}}, sort=[("updated_at", -1)]
    )
    return {
        "preference": cast(Preference, old["preference"]) if old else "auto",
        "round_length": DEFAULT_ROUND_LENGTH,
        "follow_up": True,
    }


async def update(
    db: Database,
    owner_id: str,
    now: datetime,
    *,
    preference: Preference | None = None,
    round_length: RoundLength | None = None,
    follow_up: bool | None = None,
) -> LearnSettingsDoc:
    """只改传了的; 没传的保留现在的值 (第一次存时, 现在的值可能来自旧的按知识库的设置)."""
    current = await get(db, owner_id)
    saved: LearnSettingsDoc = {
        "preference": preference or current["preference"],
        "round_length": round_length or current["round_length"],
        "follow_up": current["follow_up"] if follow_up is None else follow_up,
    }
    await db[COLLECTION].update_one(
        {"_id": owner_id},
        {"$set": {"owner_id": owner_id, "updated_at": now, **saved}},
        upsert=True,
    )
    return saved


async def delete_for_kb(db: Database, kb_id: str) -> None:
    await db[COLLECTION].delete_many({"kb_id": kb_id})  # 只有旧的按知识库的设置带 kb_id


async def ensure_indexes(db: Database) -> None:
    await db[COLLECTION].create_index("kb_id")  # 删知识库时
    await db[COLLECTION].create_index([("owner_id", 1), ("updated_at", -1)])  # get 的兜底
