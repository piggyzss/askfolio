"""每日额度计数器: 一个用户一天一个文档, 另外全平台一天一个文档.

    { _id: "github:1:2026-11-08", count: 4, expires_at: ... }
    { _id: "*:2026-11-08",        count: 312, expires_at: ... }     ← 全平台的总数

"检查还有没有 + 扣一次" 必须是**一个**原子操作.
如果先 find 看还剩几次, 再 $inc, 两个同时到达的请求都会看到 "还剩 1 次", 两个都放行 - 超额.

做法: 带条件的 upsert.
    filter = {_id, count < limit}, update = {$inc: {count: 1}}, upsert=True
  - 还没有今天的文档 → filter 匹配不到 → 插入一个新文档, count = 1
  - 有, 而且 count < limit → 匹配到 → count + 1
  - 有, 但 count 已经到 limit → filter 匹配不到 → 尝试插入同一个 _id
    → 唯一索引冲突 (DuplicateKeyError)
    → 用完了
整个判断由 MongoDB 在一个文档上原子完成, 并发再高也不会超.

两个边界:
  - limit <= 0: upsert 插入时不看 filter 里的 count < limit, 会直接插入 count = 1 (多放行一次).
    所以先在代码里挡掉.
  - 当天第一次, 两个请求同时到: 都匹配不到, 都去插入, 后到的那个撞唯一索引 -
    它会被误判成 "用完了". 所以撞了之后再试一次: 这时文档已经存在, 第二次走的是正常的 "匹配到就 +1".
    第二次还撞, 才是真的用完了.
"""

from datetime import datetime

from pymongo.errors import DuplicateKeyError

from app.core.db import Database

COLLECTION = "quota"


async def try_consume(db: Database, key: str, limit: int, expires_at: datetime) -> bool:
    """扣一次. 还有额度返回 True; 已经到 limit 返回 False (这次没有扣)."""
    if limit <= 0:
        return False
    for _ in range(2):
        try:
            await db[COLLECTION].update_one(
                {"_id": key, "count": {"$lt": limit}},
                {"$inc": {"count": 1}, "$setOnInsert": {"expires_at": expires_at}},
                upsert=True,
            )
        except DuplicateKeyError:
            continue
        return True
    return False


async def refund(db: Database, key: str) -> None:
    """把扣掉的一次还回去: 请求在用户拿到任何内容之前就失败了, 这次不该算."""
    await db[COLLECTION].update_one({"_id": key, "count": {"$gt": 0}}, {"$inc": {"count": -1}})


async def used(db: Database, key: str) -> int:
    doc = await db[COLLECTION].find_one({"_id": key})
    return int(doc["count"]) if doc else 0


async def ensure_indexes(db: Database) -> None:
    # 过期自动删除: 计数器只对当天有意义, 留两天就够 (跨时区查看, 排查问题)
    await db[COLLECTION].create_index("expires_at", expireAfterSeconds=0)
