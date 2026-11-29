"""按步骤汇总模型调用的成本和耗时: 每一步 (问答 / 出题 / 批改 ...) 调了几次、多慢、多少 token、多少钱.

数据来自 llm_usage (每调一次模型记一条, 见 app/modules/settings/repositories/llm_usage.py), 单价在 app/llm/pricing.py.

    cd services/api && uv run python -m scripts.llm_costs            # 最近 7 天
    cd services/api && uv run python -m scripts.llm_costs --days 30
    ... --user u_xxx   只看一个用户

怎么读:
  首字 p50     一半的调用在这么多毫秒内收到第一个字 (中位数)
  总耗时 p50 / p90   一半 / 九成的调用在这么久内写完; p90 看的是「慢的那些」有多慢
  输入 / 输出  平均每次多少 token: 输入大多是给的原文, 输出是模型写的
  每次 / 合计  估算的美元成本 (表里没有单价的模型显示 —)
2026-11-19 之前的记录没有步骤和耗时, 归在 (earlier) 一行.
"""

import argparse
import asyncio
import statistics
from collections import defaultdict
from datetime import UTC, datetime, timedelta
from typing import Any

from app.core import db as database
from app.core.config import get_settings
from app.llm.pricing import cost_usd


def percentile(values: list[int], p: float) -> int | None:
    if not values:
        return None
    ordered = sorted(values)
    return ordered[min(len(ordered) - 1, round(p * (len(ordered) - 1)))]


def summarize(rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """把流水按 (步骤, 模型) 分组算好: 纯函数, 测试直接喂几条假的流水."""
    groups: dict[tuple[str, str], list[dict[str, Any]]] = defaultdict(list)
    for row in rows:
        groups[(row.get("step") or "(earlier)", row["model"])].append(row)
    out = []
    for (step, model), items in groups.items():
        totals = [r["total_ms"] for r in items if r.get("total_ms") is not None]
        firsts = [r["first_token_ms"] for r in items if r.get("first_token_ms") is not None]
        tokens_in = sum(r["input_tokens"] for r in items)
        tokens_out = sum(r["output_tokens"] for r in items)
        tokens_cached = sum(r.get("cached_input_tokens") or 0 for r in items)
        cost = cost_usd(model, tokens_in, tokens_out, tokens_cached)
        out.append(
            {
                "step": step,
                "model": model,
                "calls": len(items),
                "first_p50": percentile(firsts, 0.5),
                "total_p50": percentile(totals, 0.5),
                "total_p90": percentile(totals, 0.9),
                "avg_in": round(statistics.mean(r["input_tokens"] for r in items)),
                "avg_out": round(statistics.mean(r["output_tokens"] for r in items)),
                # 输入里有多少比例命中了提示词缓存: 一直是 0 说明前缀每次都在变 (见 app/llm/chat/anthropic.py 开头)
                "cached_pct": round(100 * tokens_cached / tokens_in) if tokens_in else 0,
                "cost": cost,
                "cost_per_call": cost / len(items) if cost is not None else None,
            }
        )
    return sorted(out, key=lambda g: -(g["cost"] or 0))


def _fmt(value: Any, unit: str = "") -> str:
    if value is None:
        return "—"
    if isinstance(value, float):
        return f"${value:.5f}" if value < 0.01 else f"${value:.3f}"
    return f"{value}{unit}"


async def main(days: int, user: str | None) -> None:
    s = get_settings()
    await database.connect(s.mongo_url, s.db_name)
    db = database.get_db()
    since = datetime.now(UTC) - timedelta(days=days)
    query: dict[str, Any] = {"created_at": {"$gte": since}}
    if user:
        query["user_id"] = user
    rows = await db["llm_usage"].find(query).to_list(None)
    groups = summarize(rows)
    print(f"last {days} days, {len(rows)} calls" + (f", user {user}" if user else ""))
    header = [
        "step",
        "model",
        "calls",
        "first p50",
        "total p50",
        "total p90",
        "avg in",
        "avg out",
        "cached",
        "per call",
        "total",
    ]
    lines = [
        [
            g["step"],
            g["model"],
            str(g["calls"]),
            _fmt(g["first_p50"], "ms"),
            _fmt(g["total_p50"], "ms"),
            _fmt(g["total_p90"], "ms"),
            str(g["avg_in"]),
            str(g["avg_out"]),
            f"{g['cached_pct']}%",
            _fmt(g["cost_per_call"]),
            _fmt(g["cost"]),
        ]
        for g in groups
    ]
    widths = [max(len(r[i]) for r in [header, *lines]) for i in range(len(header))]
    for r in [header, *lines]:
        print("  ".join(c.ljust(w) for c, w in zip(r, widths, strict=True)))
    known = [g["cost"] for g in groups if g["cost"] is not None]
    if known:
        print(f"estimated total: {_fmt(sum(known))} (models without a price are not counted)")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--days", type=int, default=7)
    parser.add_argument("--user")
    args = parser.parse_args()
    asyncio.run(main(args.days, args.user))
