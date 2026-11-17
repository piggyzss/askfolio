"""LLM 用量流水: 每回答一次记一条. 只增不改.

用途: 看清楚钱花在哪 (平台的 key 一天花了多少 token, 哪些用户用得最多),
以后做 "用量" 页面, 按 token 设上限, 都从这张表算.
"""

from datetime import datetime
from typing import Literal

from app.db import Database

COLLECTION = "llm_usage"

Source = Literal["platform", "user"]


async def record(
    db: Database,
    *,
    user_id: str,
    kb_id: str,
    source: Source,
    provider: str,
    model: str,
    input_tokens: int,
    output_tokens: int,
    now: datetime,
) -> str:
    """返回这条记录的 id: 问答历史用它指向这次的用量 (见 ask_history.py)."""
    result = await db[COLLECTION].insert_one(
        {
            "user_id": user_id,
            "kb_id": kb_id,
            "source": source,
            "provider": provider,
            "model": model,
            "input_tokens": input_tokens,
            "output_tokens": output_tokens,
            "created_at": now,
        }
    )
    return str(result.inserted_id)


async def summarize(db: Database, user_id: str, since: datetime) -> dict[Source, dict[str, int]]:
    """从 since 起, 按来源 (免费 / 自己的 key) 汇总: 回答了几次, 输入输出各多少 token.

    聚合在数据库里做 ($group), 不把流水一条条读回来: 用得多的用户一个月可能有上千条.
    走 (user_id, created_at) 索引.
    """
    rows = await db[COLLECTION].aggregate(
        [
            {"$match": {"user_id": user_id, "created_at": {"$gte": since}}},
            {
                "$group": {
                    "_id": "$source",
                    "answers": {"$sum": 1},
                    "input_tokens": {"$sum": "$input_tokens"},
                    "output_tokens": {"$sum": "$output_tokens"},
                }
            },
        ]
    )
    return {
        row["_id"]: {k: row[k] for k in ("answers", "input_tokens", "output_tokens")}
        async for row in rows
    }


async def ensure_indexes(db: Database) -> None:
    await db[COLLECTION].create_index([("user_id", 1), ("created_at", -1)])
