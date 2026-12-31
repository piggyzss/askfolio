"""Research Agent 决策质量的确定性评测。

工具策略、参数 Schema 有效性和停止时机分别统计，避免把不同问题混成一个分数。
这些规则指标是可观测行为的代理指标，不代表工具选择全局最优或答案正确。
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


@dataclass(frozen=True)
class ArgumentScore:
    checked: int
    valid: int
    invalid: int


@dataclass(frozen=True)
class StopScore:
    stop_reason: str
    evaluated: bool
    appropriate: bool | None
    missing_docs: int


def score_decisions(
    steps: Sequence[dict[str, Any]], expected: dict[str, Any]
) -> DecisionScore:
    """按样本声明的 allowed_tools 检查工具选择。"""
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


def score_argument_validity(steps: Sequence[dict[str, Any]]) -> ArgumentScore:
    """统计已知工具调用的 Pydantic 参数 Schema 校验结果。

    None 表示无法评估（例如未知工具），不进入分母。语义层面的参数错误
    （例如 doc_id 不存在）属于工具执行错误，不等同于 Schema 无效。
    """
    results = [
        step["arguments_valid"]
        for step in steps
        if step.get("kind") == "tool" and step.get("arguments_valid") is not None
    ]
    valid = sum(value is True for value in results)
    return ArgumentScore(checked=len(results), valid=valid, invalid=len(results) - valid)


def score_stop_decision(
    evidence_docs: Sequence[str],
    expected: dict[str, Any],
    stop_reason: str,
) -> StopScore:
    """评估自然结束时证据是否达到样本要求。

    只评价 model_finished；工具预算耗尽和模型异常不算作模型主动停止决策。
    这是基于证据覆盖的代理指标，不声称能判断所有任务的最佳探索时机。
    """
    if stop_reason != "model_finished":
        return StopScore(stop_reason, False, None, 0)

    expected_docs = set(expected.get("expected_docs", []))
    should_abstain = bool(expected.get("should_abstain", False))
    found_docs = set(evidence_docs)
    if should_abstain:
        appropriate = not found_docs
        return StopScore(stop_reason, True, appropriate, 0)

    if not expected_docs:
        raise ValueError("expected_docs must be non-empty unless should_abstain is true")
    missing = len(expected_docs - found_docs)
    return StopScore(stop_reason, True, missing == 0, missing)


def summarize_decisions(
    scores: Sequence[DecisionScore],
    argument_scores: Sequence[ArgumentScore] = (),
    stop_scores: Sequence[StopScore] = (),
) -> dict[str, Any]:
    """汇总工具策略、参数 Schema 和自然停止决策指标。"""
    evaluated = [item for item in scores if item.compliance is not None]
    calls = sum(item.calls for item in scores)
    allowed_calls = sum(item.allowed_calls for item in scores)
    checked_args = sum(item.checked for item in argument_scores)
    valid_args = sum(item.valid for item in argument_scores)
    evaluated_stops = [item for item in stop_scores if item.evaluated]
    correct_stops = sum(item.appropriate is True for item in evaluated_stops)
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
        "argument_schema_validity_rate": round(valid_args / checked_args, 3)
        if checked_args
        else None,
        "arguments_checked": checked_args,
        "invalid_arguments": checked_args - valid_args,
        "stop_decision_accuracy": round(correct_stops / len(evaluated_stops), 3)
        if evaluated_stops
        else None,
        "stop_decisions_evaluated": len(evaluated_stops),
        "premature_stops": len(evaluated_stops) - correct_stops,
        "stop_decisions_skipped": len(stop_scores) - len(evaluated_stops),
    }
