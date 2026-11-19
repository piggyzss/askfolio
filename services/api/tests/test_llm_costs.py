"""成本统计脚本的汇总 (纯函数): 按 (步骤, 模型) 分组, 算耗时分位数、平均 token、估算成本."""

from scripts.llm_costs import percentile, summarize


def row(step: str | None, total: int | None, model: str = "gemini-3.5-flash-lite") -> dict:
    return {
        "step": step,
        "model": model,
        "input_tokens": 1_000_000,
        "output_tokens": 100_000,
        "first_token_ms": total // 2 if total else None,
        "total_ms": total,
    }


def test_groups_by_step_and_prices_known_models() -> None:
    rows = [
        row("grade", 1000),
        row("grade", 3000),
        row("grade", 2000),
        row("ask", 500, model="no-price"),
        row(None, None),
    ]
    groups = {g["step"]: g for g in summarize(rows)}
    grade = groups["grade"]
    assert (grade["calls"], grade["total_p50"], grade["first_p50"]) == (3, 2000, 1000)
    # 单价 0.30 / 2.50 美元每百万: 每次 0.30 + 0.25
    assert round(grade["cost_per_call"], 4) == 0.55
    assert groups["ask"]["cost"] is None  # 没有单价: 不估钱
    assert groups["(earlier)"]["total_p50"] is None  # 早先的记录没有耗时


def test_percentile() -> None:
    assert percentile([], 0.5) is None
    assert percentile([5, 1, 3], 0.5) == 3
    assert percentile(list(range(1, 11)), 0.9) == 9
