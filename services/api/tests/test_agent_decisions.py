"""Research Agent 决策评测的纯函数测试。"""

import pytest

from app.llm.types import ToolCall
from app.modules.ask.agent.graph import _arguments_valid
from app.modules.tools import api as tool_api
from eval.agent.decisions import (
    score_argument_validity,
    score_decisions,
    score_stop_decision,
    summarize_decisions,
)


def tool(
    name: str,
    *,
    repeated: bool = False,
    arguments_valid: bool | None = True,
) -> dict[str, object]:
    return {
        "kind": "tool",
        "tool": name,
        "repeated": repeated,
        "arguments_valid": arguments_valid,
    }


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


def test_argument_schema_validity_ignores_unobservable_calls() -> None:
    result = score_argument_validity(
        [
            tool("search", arguments_valid=True),
            tool("search", arguments_valid=False),
            tool("unknown", arguments_valid=None),
        ]
    )

    assert result.checked == 2
    assert result.valid == 1
    assert result.invalid == 1


def test_stop_decision_is_correct_when_required_evidence_is_found() -> None:
    result = score_stop_decision(
        ["guide.md", "errors.md"],
        {"expected_docs": ["guide.md", "errors.md"]},
        "model_finished",
    )

    assert result.evaluated is True
    assert result.appropriate is True
    assert result.missing_docs == 0


def test_stop_decision_detects_premature_stop() -> None:
    result = score_stop_decision(
        ["guide.md"],
        {"expected_docs": ["guide.md", "errors.md"]},
        "model_finished",
    )

    assert result.evaluated is True
    assert result.appropriate is False
    assert result.missing_docs == 1


@pytest.mark.parametrize("reason", ["tool_limit", "model_error"])
def test_budget_or_model_error_is_not_scored_as_model_stop(reason: str) -> None:
    result = score_stop_decision(
        ["guide.md"],
        {"expected_docs": ["guide.md", "errors.md"]},
        reason,
    )

    assert result.evaluated is False
    assert result.appropriate is None


def test_abstention_stop_is_correct_only_with_empty_evidence() -> None:
    expected = {"expected_docs": [], "should_abstain": True}

    assert score_stop_decision([], expected, "model_finished").appropriate is True
    assert score_stop_decision(["unexpected.md"], expected, "model_finished").appropriate is False


def test_decision_summary_uses_each_metric_own_denominator() -> None:
    summary = summarize_decisions(
        [
            score_decisions([tool("search")], {"allowed_tools": ["search"]}),
            score_decisions([tool("other")], {"allowed_tools": ["search"]}),
            score_decisions([], {}),
        ],
        [
            score_argument_validity([tool("search", arguments_valid=True)]),
            score_argument_validity([tool("search", arguments_valid=False)]),
        ],
        [
            score_stop_decision(["guide.md"], {"expected_docs": ["guide.md"]}, "model_finished"),
            score_stop_decision(
                ["guide.md"], {"expected_docs": ["guide.md", "errors.md"]}, "model_finished"
            ),
            score_stop_decision([], {"expected_docs": ["guide.md"]}, "tool_limit"),
        ],
    )

    assert summary["tool_policy_compliance_rate"] == 0.5
    assert summary["argument_schema_validity_rate"] == 0.5
    assert summary["stop_decision_accuracy"] == 0.5
    assert summary["premature_stops"] == 1
    assert summary["stop_decisions_skipped"] == 1


def test_empty_decision_summary_has_null_rates() -> None:
    summary = summarize_decisions([])

    assert summary["tool_policy_compliance_rate"] is None
    assert summary["tool_policy_call_rate"] is None
    assert summary["argument_schema_validity_rate"] is None
    assert summary["stop_decision_accuracy"] is None



def test_agent_records_tool_argument_schema_validity() -> None:
    search = tool_api.REGISTRY["search"]
    assert _arguments_valid(ToolCall("1", "search", {"query": "refund"}), search) is True
    assert _arguments_valid(ToolCall("2", "search", {"query": ""}), search) is False
