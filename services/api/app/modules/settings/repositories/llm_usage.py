"""LLM 用量流水: 每调一次模型记一条. 只增不改.

用途: 看清楚钱花在哪 (平台的 key 一天花了多少 token, 哪些用户用得最多, 哪一步最贵、最慢),
"用量" 页面, 按 token 设上限, 以后给批改定价, 都从这张表算. 按步骤汇总成本和耗时: scripts/llm_costs.py.

一条记录: 谁 (user_id, kb_id), 用谁的 key (source), 哪家哪个模型, 哪一步 (step),
输入输出各多少 token, 首字和写完各用了多少毫秒 (见 app/llm/timing.py), 什么时候.
"""

from datetime import datetime
from typing import Literal

from app.core.db import Database
from app.llm import Completion

COLLECTION = "llm_usage"

Source = Literal["platform", "user"]


async def record(
    db: Database,
    *,
    user_id: str,
    kb_id: str,
    source: Source,
    provider: str,
    completion: Completion,
    now: datetime,
) -> str:
    """返回这条记录的 id: 问答历史用它指向这次的用量 (见 ask_history.py)."""
    result = await db[COLLECTION].insert_one(
        {
            "user_id": user_id,
            "kb_id": kb_id,
            "source": source,
            "provider": provider,
            "model": completion.model,
            "step": completion.step,
            "input_tokens": completion.input_tokens,
            "output_tokens": completion.output_tokens,
            # 输入里有多少是从服务商的提示词缓存读的 (便宜很多): 看缓存有没有在起作用 (scripts/llm_costs.py 的 cached%)
            "cached_input_tokens": completion.cached_input_tokens,
            "first_token_ms": completion.first_token_ms,
            "total_ms": completion.total_ms,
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
    # 按时间段汇总所有人的 (scripts/llm_costs.py)
    await db[COLLECTION].create_index([("created_at", -1)])
