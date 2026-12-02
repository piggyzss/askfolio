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

from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

from app.core.db import Database

COLLECTION = "quota"


async def try_consume(
    db: Database, key: str, limit: int, expires_at: datetime, amount: int = 1
) -> bool:
    """扣 amount 次 (默认一次; 星星一次扣好几颗). 扣完不超过 limit 返回 True; 不够返回 False (这次没有扣).

    条件写成 count <= limit - amount: amount = 1 时就是 count < limit.
    """
    if amount <= 0 or limit < amount:
        return False
    for _ in range(2):
        try:
            await db[COLLECTION].update_one(
                {"_id": key, "count": {"$lte": limit - amount}},
                {"$inc": {"count": amount}, "$setOnInsert": {"expires_at": expires_at}},
                upsert=True,
            )
        except DuplicateKeyError:
            continue
        return True
    return False


async def count(db: Database, key: str) -> int:
    """现在扣到几次了 (只读, 给界面显示「今天还剩几次」). 还没有这个计数器 = 0."""
    doc = await db[COLLECTION].find_one({"_id": key}, {"count": 1})
    return int(doc["count"]) if doc else 0


async def refund(db: Database, key: str, amount: int = 1) -> None:
    """把扣掉的 amount 次还回去: 请求在用户拿到任何内容之前就失败了, 这次不该算."""
    await db[COLLECTION].update_one(
        {"_id": key, "count": {"$gte": amount}}, {"$inc": {"count": -amount}}
    )


async def add(db: Database, key: str, amount: int, expires_at: datetime) -> int:
    """不设上限地加 amount, 返回加完以后的总数 (平台模型当天花了多少 token 用它记).

    find_one_and_update 是一个原子操作: 多个实例同时加, 每个拿到的都是 "加完我这一笔" 时的总数,
    所以 "谁让总数第一次越过上限" 是确定的, 不会两个都以为自己是第一个.
    """
    doc = await db[COLLECTION].find_one_and_update(
        {"_id": key},
        {"$inc": {"count": amount}, "$setOnInsert": {"expires_at": expires_at}},
        upsert=True,
        return_document=ReturnDocument.AFTER,
    )
    assert doc is not None  # upsert + 返回更新后的文档: 一定有
    return int(doc["count"])


async def mark_once(db: Database, key: str, flag: str) -> bool:
    """在计数器上记一个标记; 只有第一次标记的那个调用返回 True.

    用途: "今天的花费到上限了" 这类报警一天只报一次. 多个实例同时越线, 只有一个能把 flag 从无改成有.
    计数器不存在时返回 False (还没开始计数, 没什么可报的).
    """
    result = await db[COLLECTION].update_one(
        {"_id": key, flag: {"$ne": True}}, {"$set": {flag: True}}
    )
    return result.modified_count == 1


async def used(db: Database, key: str) -> int:
    doc = await db[COLLECTION].find_one({"_id": key})
    return int(doc["count"]) if doc else 0


async def ensure_indexes(db: Database) -> None:
    # 过期自动删除: 计数器只对当天有意义, 留两天就够 (跨时区查看, 排查问题)
    await db[COLLECTION].create_index("expires_at", expireAfterSeconds=0)
