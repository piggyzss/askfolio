"""Research Agent 决策策略评测的纯函数测试。"""

import pytest
from eval.agent.decisions import score_decisions, summarize_decisions


def tool(name: str, *, repeated: bool = False) -> dict[str, object]:
    return {"kind": "tool", "tool": name, "repeated": repeated}


def test_allowed_tool_choices_pass_without_requiring_one_exact_path() -> None:
    result = score_decisions(
        [tool("search"), tool("read_section")],
        {"allowed_tools": ["search", "read_section", "get_outline"]},
    )

    assert result.calls == 2
    assert result.allowed_calls == 2
    assert result.unexpected_calls == 0
    assert result.compliance is True


def test_unexpected_tool_choice_fails_policy_compliance() -> None:
    result = score_decisions(
        [tool("search"), tool("concept_relations")],
        {"allowed_tools": ["search", "read_section"]},
    )

    assert result.allowed_calls == 1
    assert result.unexpected_calls == 1
    assert result.compliance is False


def test_repeated_call_is_still_a_model_tool_choice() -> None:
    result = score_decisions(
        [tool("search"), tool("unknown", repeated=True)],
        {"allowed_tools": ["search"]},
    )

    assert result.calls == 2
    assert result.unexpected_calls == 1


def test_unannotated_or_no_tool_task_is_not_scored() -> None:
    assert score_decisions([tool("search")], {}).compliance is None
    assert score_decisions([], {"allowed_tools": ["search"]}).compliance is None


def test_invalid_allowed_tools_contract_is_rejected() -> None:
    with pytest.raises(ValueError):
        score_decisions([], {"allowed_tools": ["search", 1]})


def test_decision_summary_uses_only_evaluable_tasks() -> None:
    scores = [
        score_decisions([tool("search")], {"allowed_tools": ["search"]}),
        score_decisions([tool("other")], {"allowed_tools": ["search"]}),
        score_decisions([], {}),
    ]
    summary = summarize_decisions(scores)

    assert summary["evaluated_questions"] == 2
    assert summary["tool_policy_compliance_rate"] == 0.5
    assert summary["tool_policy_call_rate"] == 0.5
    assert summary["unexpected_tool_calls"] == 1


def test_empty_decision_summary_has_null_rates() -> None:
    summary = summarize_decisions([])

    assert summary["tool_policy_compliance_rate"] is None
    assert summary["tool_policy_call_rate"] is None
