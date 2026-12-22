"""Research Agent 工具选择策略的确定性评测。

allowed_tools 是样本级的可接受工具集合，不要求 Agent 走唯一工具路径。
该评测只衡量工具选择是否违反样本策略，不把工具执行成功等同于决策正确。
"""

from collections.abc import Sequence
from dataclasses import dataclass
from typing import Any


@dataclass(frozen=True)
class DecisionScore:
    calls: int
    allowed_calls: int
    unexpected_calls: int
    compliance: bool | None


def score_decisions(
    steps: Sequence[dict[str, Any]], expected: dict[str, Any]
) -> DecisionScore:
    """按样本声明的 allowed_tools 检查工具选择。

    未标注 allowed_tools 时 compliance 为 None，不纳入汇总分母。
    重复调用仍是模型做出的工具选择，因此计入调用策略检查。
    """
    allowed = expected.get("allowed_tools")
    if allowed is None:
        return DecisionScore(0, 0, 0, None)
    if not isinstance(allowed, list) or not all(
        isinstance(name, str) and name for name in allowed
    ):
        raise ValueError("allowed_tools must be a list of non-empty tool names")

    selected = [
        str(step["tool"])
        for step in steps
        if step.get("kind") == "tool" and step.get("tool")
    ]
    allowed_set = set(allowed)
    unexpected = sum(name not in allowed_set for name in selected)
    return DecisionScore(
        calls=len(selected),
        allowed_calls=len(selected) - unexpected,
        unexpected_calls=unexpected,
        compliance=(unexpected == 0) if selected else None,
    )


def summarize_decisions(scores: Sequence[DecisionScore]) -> dict[str, Any]:
    """汇总策略符合率；未标注或没有工具选择的任务不进入任务级分母。"""
    evaluated = [item for item in scores if item.compliance is not None]
    calls = sum(item.calls for item in scores)
    allowed_calls = sum(item.allowed_calls for item in scores)
    return {
        "evaluated_questions": len(evaluated),
        "tool_policy_compliance_rate": round(
            sum(bool(item.compliance) for item in evaluated) / len(evaluated), 3
        )
        if evaluated
        else None,
        "tool_policy_call_rate": round(allowed_calls / calls, 3) if calls else None,
        "unexpected_tool_calls": sum(item.unexpected_calls for item in scores),
        "tool_calls_checked": calls,
    }
