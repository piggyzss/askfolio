"""一次性登录码: GitHub / Google 在网页上登录完, 网页把 "这是哪个用户" 交回手机 App 用的.

    { _id: <登录码的 sha256>, user_id, code_challenge, expires_at }

网页 (已经登录) 问后端要一个登录码, 跳回 App; App 拿登录码 + code_verifier 来换令牌.
60 秒过期, 只能用一次 (取的时候就删), 和 PKCE 的 code_challenge 绑在一起 (见 app/modules/auth/services/tokens.py).
"""

from datetime import datetime

from app.core.db import Database

COLLECTION = "sign_in_codes"


async def insert(
    db: Database, code_hash: str, *, user_id: str, code_challenge: str, expires_at: datetime
) -> None:
    await db[COLLECTION].insert_one(
        {
            "_id": code_hash,
            "user_id": user_id,
            "code_challenge": code_challenge,
            "expires_at": expires_at,
        }
    )


async def take(db: Database, code_hash: str, now: datetime) -> tuple[str, str] | None:
    """取出并删掉 (只能用一次), 返回 (user_id, code_challenge). 不存在或过期返回 None.

    先删再核对 verifier: 核对失败, 这个码也作废了. 否则截到登录码的人可以拿它反复猜 verifier.
    """
    doc = await db[COLLECTION].find_one_and_delete({"_id": code_hash, "expires_at": {"$gt": now}})
    return (str(doc["user_id"]), str(doc["code_challenge"])) if doc else None


async def ensure_indexes(db: Database) -> None:
    # 过期的 (没人来换的) 自动删. TTL 每分钟扫一次, 所以 take 里还要自己比 expires_at
    await db[COLLECTION].create_index("expires_at", expireAfterSeconds=0)
