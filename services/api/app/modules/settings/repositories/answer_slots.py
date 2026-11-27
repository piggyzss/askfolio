"""每人同时在出的回答: 一个用户一个文档, 里面是他正占着的名额 (每个带到期时间).

    { _id: "github:1", slots: [{id: "a1b2", expires_at: ...}, ...], expires_at: ... }

"看还有没有空位 + 占一个" 和额度计数器 (quota.py) 一样必须是一个原子操作, 做法也一样:
    filter = {_id, "slots.<limit-1>" 不存在}   (数组里还不到 limit 个)
    update = {$push: 新名额}, upsert=True
  - 还没有文档 → 插入一个, 只有这一个名额
  - 有, 不到 limit 个 → 匹配到, 追加
  - 有, 已经 limit 个 → 匹配不到 → 尝试插入同一个 _id → 唯一索引冲突 → 满了
当天第一次两个请求同时到的那种误判, 也和 quota.py 一样: 撞了再试一次.

名额为什么带到期时间 (租约): 正常情况下回答结束 (写完, 出错, 用户断开) 时归还.
但进程被杀 / 崩溃时来不及还, 不带到期的话这个人就永远少一个名额. 占之前先把过期的清掉.
文档本身的 expires_at 是最后一个名额的到期时间, TTL 索引据此把不活跃用户的文档清掉.
"""

from datetime import datetime

from pymongo.errors import DuplicateKeyError

from app.core.db import Database

COLLECTION = "answer_slots"


async def take(
    db: Database, user_id: str, slot_id: str, limit: int, now: datetime, expires_at: datetime
) -> bool:
    """占一个名额. 占到了返回 True; 已经有 limit 个没到期的, 返回 False."""
    if limit <= 0:
        return False
    await db[COLLECTION].update_one(
        {"_id": user_id}, {"$pull": {"slots": {"expires_at": {"$lte": now}}}}
    )
    for _ in range(2):
        try:
            await db[COLLECTION].update_one(
                {"_id": user_id, f"slots.{limit - 1}": {"$exists": False}},
                {
                    "$push": {"slots": {"id": slot_id, "expires_at": expires_at}},
                    "$max": {"expires_at": expires_at},
                },
                upsert=True,
            )
        except DuplicateKeyError:
            continue
        return True
    return False


async def give_back(db: Database, user_id: str, slot_id: str) -> None:
    await db[COLLECTION].update_one({"_id": user_id}, {"$pull": {"slots": {"id": slot_id}}})


async def held(db: Database, user_id: str, now: datetime) -> int:
    """现在占着几个 (没到期的). 只给测试和排查用."""
    doc = await db[COLLECTION].find_one({"_id": user_id})
    return sum(1 for s in (doc or {}).get("slots", []) if s["expires_at"] > now)


async def ensure_indexes(db: Database) -> None:
    await db[COLLECTION].create_index("expires_at", expireAfterSeconds=0)
