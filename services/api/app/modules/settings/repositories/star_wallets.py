"""不过期的星星: 奖励的 (达成里程碑) 和购买的 (加油包) 分开记, 每人一个文档.

    star_wallets  { _id: user_id, rewarded: 50, bought: 100, updated_at }
    star_grants   { _id: "github:1:milestone:answers:100", owner_id, book: "rewarded", stars: 50, reason, at }

每天赠送的那部分不在这里: 那是 quota 集合里的一个按天计数器 (stars:<user>:<日期>, 记今天花了几颗), 过了零点自己过期.

花: 带条件的 $inc ({book >= n} → -n), 一个原子操作, 两个请求同时花也不会花成负数.
加: 每一笔都先在 star_grants 记一条 (_id 是这笔的来源, 唯一), 记成功了才加.
同一笔 (同一个里程碑、同一笔 App Store 交易) 再来一次会撞唯一索引, 不会加两次.
"""

from datetime import datetime
from typing import Literal

from pymongo.errors import DuplicateKeyError

from app.core.db import Database

COLLECTION = "star_wallets"
GRANTS = "star_grants"

Book = Literal["rewarded", "bought"]
BOOKS: tuple[Book, ...] = ("rewarded", "bought")  # 花的先后: 先奖励的, 最后才是花钱买的


async def books(db: Database, user_id: str) -> dict[Book, int]:
    doc = await db[COLLECTION].find_one({"_id": user_id}) or {}
    return {b: int(doc.get(b, 0)) for b in BOOKS}


async def take(db: Database, user_id: str, book: Book, amount: int, now: datetime) -> bool:
    """从一本账里花 amount 颗; 不够返回 False (这次没有扣)."""
    if amount <= 0:
        return True
    result = await db[COLLECTION].update_one(
        {"_id": user_id, book: {"$gte": amount}},
        {"$inc": {book: -amount}, "$set": {"updated_at": now}},
    )
    return result.modified_count == 1


async def put_back(db: Database, user_id: str, book: Book, amount: int, now: datetime) -> None:
    """加回去 (退回刚花掉的; grant 记好账以后真正加上也用它)."""
    await db[COLLECTION].update_one(
        {"_id": user_id}, {"$inc": {book: amount}, "$set": {"updated_at": now}}, upsert=True
    )


async def grant(
    db: Database, user_id: str, key: str, book: Book, amount: int, reason: str, now: datetime
) -> bool:
    """加一笔 (key 是这笔的来源, 同一个 key 只加一次). 真加了返回 True."""
    try:
        await db[GRANTS].insert_one(
            {
                "_id": f"{user_id}:{key}",
                "owner_id": user_id,
                "book": book,
                "stars": amount,
                "reason": reason,
                "at": now,
            }
        )
    except DuplicateKeyError:
        return False
    await put_back(db, user_id, book, amount, now)
    return True


async def ensure_indexes(db: Database) -> None:
    await db[GRANTS].create_index("owner_id")
