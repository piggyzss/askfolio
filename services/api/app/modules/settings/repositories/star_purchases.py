"""App Store 买的加油包, 一笔交易一条 (_id 是苹果的 transactionId, 唯一).

    star_purchases  { _id: "2000000123456789", owner_id, product_id, stars, environment, at }

为什么不只靠 star_grants: star_grants 的 _id 带着用户 id (同一个人的同一笔只加一次), 拦不住
「把别人的交易签名拿来, 用自己的账号领一次」. 这里按交易号全局唯一, 第一个领的账号才算.
"""

from datetime import datetime

from pymongo.errors import DuplicateKeyError

from app.core.db import Database

COLLECTION = "star_purchases"


async def claim(
    db: Database,
    transaction_id: str,
    owner_id: str,
    product_id: str,
    stars: int,
    environment: str,
    now: datetime,
) -> str:
    """记下这笔交易; 返回这笔交易属于谁 (新记的就是 owner_id; 以前记过的是当时那个人)."""
    try:
        await db[COLLECTION].insert_one(
            {
                "_id": transaction_id,
                "owner_id": owner_id,
                "product_id": product_id,
                "stars": stars,
                "environment": environment,
                "at": now,
            }
        )
        return owner_id
    except DuplicateKeyError:
        doc = await db[COLLECTION].find_one({"_id": transaction_id}, {"owner_id": 1})
        return str(doc["owner_id"]) if doc else owner_id


async def ensure_indexes(db: Database) -> None:
    await db[COLLECTION].create_index("owner_id")
