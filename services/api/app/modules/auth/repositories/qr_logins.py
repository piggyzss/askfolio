"""扫码登录网页: 网页登录页上的一个二维码 = 这里的一条记录.

    {
      _id: "<随机串>",            ← 二维码里就是它 (askfolio://qr/<id>), 看到二维码的人都知道
      code_challenge: "...",      ← 浏览器留着 code_verifier, 只有它能兑换 (PKCE, 见 tokens.py)
      device: "Chrome · macOS",   ← 给 App 的确认页看: 「将在哪个浏览器登录」
      status: "pending" | "scanned" | "approved" | "rejected",
      code: "<一次性登录码>" | null,  ← App 确认后才有; 网页拿它 + code_verifier 去兑换
      expires_at
    }

不存用户 id: 「是哪个用户」在一次性登录码里 (sign_in_codes), 那边 60 秒过期、取出即删.
2 分钟过期, 自动删除 (TTL 索引).
"""

from datetime import datetime
from typing import Any

from pymongo import ReturnDocument

from app.core.db import Database

COLLECTION = "qr_logins"

# 还能扫、还能确认的状态
_OPEN = ["pending", "scanned"]


async def insert(
    db: Database, qr_id: str, *, code_challenge: str, device: str, expires_at: datetime
) -> None:
    await db[COLLECTION].insert_one(
        {
            "_id": qr_id,
            "code_challenge": code_challenge,
            "device": device,
            "status": "pending",
            "code": None,
            "expires_at": expires_at,
        }
    )


async def get(db: Database, qr_id: str, now: datetime) -> dict[str, Any] | None:
    """没过期的那条; 不存在或过期返回 None."""
    return await db[COLLECTION].find_one({"_id": qr_id, "expires_at": {"$gt": now}})


async def move(
    db: Database, qr_id: str, now: datetime, *, status: str, code: str | None = None
) -> dict[str, Any] | None:
    """还在 pending / scanned 时才能改 (带条件的更新: 确认和取消只有一个能成功). 改不了返回 None."""
    return await db[COLLECTION].find_one_and_update(
        {"_id": qr_id, "status": {"$in": _OPEN}, "expires_at": {"$gt": now}},
        {"$set": {"status": status, "code": code}},
        return_document=ReturnDocument.AFTER,
    )


async def ensure_indexes(db: Database) -> None:
    # 过期的自动删. TTL 每分钟扫一次, 所以读的时候还要自己比 expires_at
    await db[COLLECTION].create_index("expires_at", expireAfterSeconds=0)
