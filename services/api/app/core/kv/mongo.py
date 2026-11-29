"""共享状态的 MongoDB 实现 (默认): 三个集合, 都靠 expires_at 上的 TTL 索引自动清掉过期的文档.

    kv_cache       { _id: 键, v: 值 (bytes), expires_at }
    kv_locks       { _id: 锁名, owner, expires_at }
    kv_semaphores  { _id: 信号量名, slots: [{id, expires_at}, ...], expires_at }

TTL 索引只是「打扫」: MongoDB 的后台线程大约每 60 秒才删一次, 刚过期的文档可能还在.
所以读的时候自己再比一次 expires_at, 不能只靠 TTL.

锁: 抢锁 = 「_id 不存在 或者 已经过期」时写入自己. 两个实例同时抢:
    条件 {_id, expires_at <= now} + upsert 只有一个能改到已有文档;
    文档不存在时两边都尝试插入同一个 _id → 唯一索引让后到的那个报 DuplicateKeyError → 没抢到.

信号量: 和 settings/repositories/answer_slots.py 同一个写法 (那份的注释讲了为什么这样是原子的):
    先拉掉过期的名额, 再用 {"slots.<limit-1>": 不存在} 当条件 $push.
"""

from datetime import UTC, datetime, timedelta

from bson import Binary
from pymongo.errors import DuplicateKeyError

from app.core.db import Database

CACHE = "kv_cache"
LOCKS = "kv_locks"
SEMAPHORES = "kv_semaphores"


def _now() -> datetime:
    return datetime.now(UTC)


class MongoKV:
    name = "mongo"

    def __init__(self, db: Database) -> None:
        self._db = db

    # - 缓存 -
    async def get(self, key: str) -> bytes | None:
        doc = await self._db[CACHE].find_one({"_id": key, "expires_at": {"$gt": _now()}})
        return bytes(doc["v"]) if doc else None

    async def set(self, key: str, value: bytes, ttl: float) -> None:
        await self._db[CACHE].replace_one(
            {"_id": key},
            {"v": Binary(value), "expires_at": _now() + timedelta(seconds=ttl)},
            upsert=True,
        )

    async def delete(self, key: str) -> None:
        await self._db[CACHE].delete_one({"_id": key})

    # - 锁 -
    async def try_lock(self, key: str, owner: str, ttl: float) -> bool:
        now = _now()
        try:
            await self._db[LOCKS].update_one(
                {"_id": key, "expires_at": {"$lte": now}},
                {"$set": {"owner": owner, "expires_at": now + timedelta(seconds=ttl)}},
                upsert=True,
            )
        except DuplicateKeyError:
            return False  # 锁在, 而且没过期
        return True

    async def unlock(self, key: str, owner: str) -> None:
        await self._db[LOCKS].delete_one({"_id": key, "owner": owner})

    # - 信号量 -
    async def acquire(self, name: str, holder: str, limit: int, ttl: float) -> bool:
        if limit <= 0:
            return False
        now = _now()
        expires = now + timedelta(seconds=ttl)
        coll = self._db[SEMAPHORES]
        await coll.update_one({"_id": name}, {"$pull": {"slots": {"expires_at": {"$lte": now}}}})
        for _ in range(2):  # 第一次两个请求同时插入同一个 _id 时, 后到的撞唯一索引, 再试一次
            try:
                await coll.update_one(
                    {"_id": name, f"slots.{limit - 1}": {"$exists": False}},
                    {
                        "$push": {"slots": {"id": holder, "expires_at": expires}},
                        "$max": {"expires_at": expires},
                    },
                    upsert=True,
                )
            except DuplicateKeyError:
                continue
            return True
        return False

    async def release(self, name: str, holder: str) -> None:
        await self._db[SEMAPHORES].update_one({"_id": name}, {"$pull": {"slots": {"id": holder}}})

    async def holders(self, name: str) -> int:
        doc = await self._db[SEMAPHORES].find_one({"_id": name})
        now = _now()
        return sum(1 for s in (doc or {}).get("slots", []) if s["expires_at"] > now)

    async def close(self) -> None:
        return None  # 连接归 app/core/db.py 管


async def ensure_indexes(db: Database) -> None:
    for coll in (CACHE, LOCKS, SEMAPHORES):
        await db[coll].create_index("expires_at", expireAfterSeconds=0)
