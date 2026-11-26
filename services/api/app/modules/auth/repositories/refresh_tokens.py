"""刷新令牌 (手机 App 的登录, 规则见 app/modules/auth/services/tokens.py).

    { _id: <令牌的 sha256>, user_id, family, expires_at, used_at: null | 时间, created_at }

- _id 是哈希不是令牌本身: 库被拖走, 拿到的哈希也换不出新令牌.
- family: 同一次登录续出来的一串令牌共用一个. 发现被偷 / 退出登录时, 按它整串删掉.
- used_at: 用过 (换过新的) 就记上时间, 但先不删: 它再被拿来用 = 有人手里有一份副本 (偷来的),
  这时才能认出来. 过期后由 TTL 索引自动删.
"""

from datetime import datetime

from app.core.db import Database

COLLECTION = "refresh_tokens"


async def insert(
    db: Database, token_hash: str, *, user_id: str, family: str, expires_at: datetime, now: datetime
) -> None:
    await db[COLLECTION].insert_one(
        {
            "_id": token_hash,
            "user_id": user_id,
            "family": family,
            "expires_at": expires_at,
            "used_at": None,
            "created_at": now,
        }
    )


async def use(db: Database, token_hash: str, now: datetime) -> tuple[str, str] | None:
    """把一个还没用过, 没过期的令牌标成用过, 返回 (user_id, family). 用不了返回 None.

    "检查没用过 + 标成用过" 是一个原子操作 (find_one_and_update 带条件):
    两个请求同时拿同一个令牌来续, 只有一个能成功, 另一个会被当成 "用第二次".
    """
    doc = await db[COLLECTION].find_one_and_update(
        {"_id": token_hash, "used_at": None, "expires_at": {"$gt": now}},
        {"$set": {"used_at": now}},
    )
    return (str(doc["user_id"]), str(doc["family"])) if doc else None


async def family_of_used(db: Database, token_hash: str) -> str | None:
    """这个令牌如果是 "已经用过的", 返回它的 family (调用方据此整串作废).
    不存在 / 没用过返回 None."""
    used = {"_id": token_hash, "used_at": {"$ne": None}}
    doc = await db[COLLECTION].find_one(used, {"family": 1})
    return str(doc["family"]) if doc else None


async def family_of(db: Database, token_hash: str) -> str | None:
    doc = await db[COLLECTION].find_one({"_id": token_hash}, {"family": 1})
    return str(doc["family"]) if doc else None


async def revoke_family(db: Database, family: str) -> None:
    await db[COLLECTION].delete_many({"family": family})


async def ensure_indexes(db: Database) -> None:
    await db[COLLECTION].create_index("family")
    # 过期自动删除
    await db[COLLECTION].create_index("expires_at", expireAfterSeconds=0)
