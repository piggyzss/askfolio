"""Research Agent 轨迹的确定性评分。

输入是按执行顺序排列的 Step 事件和最终证据文档名。该模块保持纯函数：
不访问数据库、不调用模型，便于单元测试和 CI 回归。
"""

from collections import Counter
from collections.abc import Sequence
from dataclasses import dataclass
from typing import Any

FAILURES = (
    "no_tools",
    "tool_errors",
    "looping",
    "hit_limit",
    "missed_docs",
    "unexpected_evidence",
)


@dataclass(frozen=True)
class Score:
    tools: int
    found_docs: int
    expected_docs: int
    tool_errors: int
    dispatch_attempts: int
    repeat_calls: int
    limit_hit: bool
    success: bool
    efficient: bool
    failure: str | None


def _normalized_target(step: dict[str, Any]) -> str:
    """统一空白和大小写，避免把 'Refund ' 与 'refund' 误判为不同目标。"""
    return " ".join(str(step.get("target", "")).split()).casefold()


def score(
    steps: Sequence[dict[str, Any]],
    evidence_docs: Sequence[str],
    expected: dict[str, Any],
) -> Score:
    """评分单次 Research Agent 运行。

    普通任务要求 expected_docs 非空，且最终证据包含所有期望文档。
    无答案任务显式设置 should_abstain=true、expected_docs=[]，并要求最终证据池为空。
    重复调用会作为 repeated=true 的 Step 事件记录；dispatch_attempts 统计扣除重复调用后的分发尝试，包含未知工具名。
    初始 RAG 检索不计入 steps；因此无答案任务允许 Agent 不再调用额外工具。
    """
    want = set(expected.get("expected_docs", []))
    should_abstain = bool(expected.get("should_abstain", False))
    if should_abstain and want:
        raise ValueError("an abstention case must have empty expected_docs")
    if not should_abstain and not want:
        raise ValueError("expected_docs must be non-empty unless should_abstain is true")

    tool_steps = [step for step in steps if step.get("kind") == "tool"]
    found_docs = len(want & set(evidence_docs))
    limit_hit = any(step.get("kind") == "limit" for step in steps)
    tool_errors = sum(
        bool(step.get("error")) and not step.get("repeated", False) for step in tool_steps
    )

    calls = Counter((step.get("tool"), _normalized_target(step)) for step in tool_steps)
    inferred_repeats = sum(count - 1 for count in calls.values() if count > 1)
    marked_repeats = sum(bool(step.get("repeated")) for step in tool_steps)
    repeat_calls = max(inferred_repeats, marked_repeats)
    dispatch_attempts = len(tool_steps) - repeat_calls

    if should_abstain:
        success = not evidence_docs and not limit_hit and tool_errors == 0
    else:
        success = found_docs == len(want) and not limit_hit

    max_tools = int(expected.get("max_tools", 6))
    efficient = (
        success
        and len(tool_steps) <= max_tools
        and tool_errors == 0
        and repeat_calls == 0
    )
    failure = None if success else _failure(
        tool_steps=tool_steps,
        tool_errors=tool_errors,
        dispatch_attempts=dispatch_attempts,
        repeat_calls=repeat_calls,
        limit_hit=limit_hit,
        should_abstain=should_abstain,
        has_evidence=bool(evidence_docs),
    )
    return Score(
        tools=len(tool_steps),
        found_docs=found_docs,
        expected_docs=len(want),
        tool_errors=tool_errors,
        dispatch_attempts=dispatch_attempts,
        repeat_calls=repeat_calls,
        limit_hit=limit_hit,
        success=success,
        efficient=efficient,
        failure=failure,
    )


def _failure(
    *,
    tool_steps: list[dict[str, Any]],
    tool_errors: int,
    dispatch_attempts: int,
    repeat_calls: int,
    limit_hit: bool,
    should_abstain: bool,
    has_evidence: bool,
) -> str:
    if should_abstain and has_evidence:
        return "unexpected_evidence"
    if not tool_steps and not should_abstain:
        return "no_tools"
    if dispatch_attempts and tool_errors * 2 >= dispatch_attempts:
        return "tool_errors"
    if repeat_calls:
        return "looping"
    if limit_hit:
        return "hit_limit"
    return "missed_docs"


def summarize(scores: Sequence[Score]) -> dict[str, Any]:
    """汇总指标。

    工具错误率分母是非重复的工具分发尝试（包含未知工具名）；
    重复调用率分母是全部工具调用尝试；文档召回按所有 expected-doc 标注做 micro average。
    """
    count = len(scores)
    total_tools = sum(item.tools for item in scores)
    total_dispatch_attempts = sum(item.dispatch_attempts for item in scores)
    total_errors = sum(item.tool_errors for item in scores)
    total_repeats = sum(item.repeat_calls for item in scores)
    total_expected_docs = sum(item.expected_docs for item in scores)

    return {
        "questions": count,
        "success_rate": round(sum(item.success for item in scores) / count, 3) if count else 0.0,
        "efficient_rate": round(sum(item.efficient for item in scores) / count, 3)
        if count
        else 0.0,
        "avg_tools": round(total_tools / count, 2) if count else 0.0,
        "doc_recall": round(
            sum(item.found_docs for item in scores) / total_expected_docs, 3
        )
        if total_expected_docs
        else None,
        "total_tools": total_tools,
        "tool_dispatch_attempts": total_dispatch_attempts,
        "tool_errors": total_errors,
        "tool_error_rate": round(total_errors / total_dispatch_attempts, 3)
        if total_dispatch_attempts
        else 0.0,
        "repeat_call_rate": round(total_repeats / total_tools, 3) if total_tools else 0.0,
        "limit_rate": round(sum(item.limit_hit for item in scores) / count, 3)
        if count
        else 0.0,
        "failures": {
            failure: sum(item.failure == failure for item in scores) for failure in FAILURES
        },
    }
