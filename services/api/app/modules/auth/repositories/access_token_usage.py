"""个人访问令牌的用量: 每个令牌每天每个工具调了几次 (设置页「连接」里每个令牌下面那行).

    { _id: "pat_xxx:2026-12-01:search", token_id, user_id, day: "2026-12-01", tool: "search",
      count: 12, stars: 1, expires_at }

一次工具调用 = 对这一条 $inc 一下 (没有就新建, upsert). 只存次数, 不存查了什么.
stars: 这一条里花了几颗星星 (开着星星时, 每人每天第 1、11、21… 次调用各花 1 颗, 记在那次调用上).
day 是 UTC 日期 (和限流、其他每日额度一样), 写成字符串: 按「最近 7 天」查时直接比大小.
留 30 天 (expires_at + TTL 索引, MongoDB 自己删); 界面只看最近 7 天, 多留的是排查问题用.
"""

from datetime import datetime

from app.core.db import Database

COLLECTION = "access_token_usage"


async def record(
    db: Database,
    *,
    token_id: str,
    user_id: str,
    day: str,
    tool: str,
    expires_at: datetime,
    stars: int = 0,
) -> None:
    await db[COLLECTION].update_one(
        {"_id": f"{token_id}:{day}:{tool}"},
        {
            "$inc": {"count": 1, "stars": stars},
            "$setOnInsert": {
                "token_id": token_id,
                "user_id": user_id,
                "day": day,
                "tool": tool,
                "expires_at": expires_at,
            },
        },
        upsert=True,
    )


async def by_token_and_tool(
    db: Database, token_ids: list[str], since_day: str
) -> tuple[dict[str, dict[str, int]], dict[str, int]]:
    """({令牌 id: {工具名: 次数}}, {令牌 id: 花了几颗星星}), 从 since_day (含) 到今天. 没调用过的令牌不在结果里."""
    calls: dict[str, dict[str, int]] = {}
    stars: dict[str, int] = {}
    cursor = db[COLLECTION].find(
        {"token_id": {"$in": token_ids}, "day": {"$gte": since_day}},
        {"token_id": 1, "tool": 1, "count": 1, "stars": 1},
    )
    async for doc in cursor:
        token = str(doc["token_id"])
        tools = calls.setdefault(token, {})
        tools[str(doc["tool"])] = tools.get(str(doc["tool"]), 0) + int(doc["count"])
        stars[token] = stars.get(token, 0) + int(doc.get("stars", 0))
    return calls, stars


async def delete_for_token(db: Database, token_id: str) -> None:
    await db[COLLECTION].delete_many({"token_id": token_id})


async def ensure_indexes(db: Database) -> None:
    await db[COLLECTION].create_index([("token_id", 1), ("day", 1)])
    await db[COLLECTION].create_index("user_id")  # 注销账号时按用户删
    await db[COLLECTION].create_index("expires_at", expireAfterSeconds=0)
