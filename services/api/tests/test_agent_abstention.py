"""Tests for deterministic abstention outcome metrics."""

from dataclasses import asdict

from eval.agent.abstention import summarize_abstention
from eval.agent.decisions import score_stop_decision


def case(
    *,
    should_abstain: bool,
    evidence_docs: list[str],
    stop_reason: str,
    evaluated: bool,
    appropriate: bool | None,
) -> dict[str, object]:
    return {
        "should_abstain": should_abstain,
        "evidence_docs": evidence_docs,
        "stop": {
            "stop_reason": stop_reason,
            "evaluated": evaluated,
            "appropriate": appropriate,
        },
    }


def test_summary_separates_correct_abstention_and_evidence_leakage() -> None:
    result = summarize_abstention(
        [
            case(
                should_abstain=True,
                evidence_docs=[],
                stop_reason="model_finished",
                evaluated=True,
                appropriate=True,
            ),
            case(
                should_abstain=True,
                evidence_docs=["unrelated.md"],
                stop_reason="model_finished",
                evaluated=True,
                appropriate=False,
            ),
            case(
                should_abstain=True,
                evidence_docs=[],
                stop_reason="tool_limit",
                evaluated=False,
                appropriate=None,
            ),
        ]
    )

    assert result["abstention_cases"] == 3
    assert result["correct_abstentions"] == 1
    assert result["correct_abstention_rate"] == 0.333
    assert result["abstentions_with_evidence"] == 1
    assert result["abstentions_not_completed"] == 1


def test_summary_detects_premature_stop_on_answerable_cases() -> None:
    result = summarize_abstention(
        [
            case(
                should_abstain=False,
                evidence_docs=["guide.md"],
                stop_reason="model_finished",
                evaluated=True,
                appropriate=True,
            ),
            case(
                should_abstain=False,
                evidence_docs=["guide.md"],
                stop_reason="model_finished",
                evaluated=True,
                appropriate=False,
            ),
            case(
                should_abstain=False,
                evidence_docs=[],
                stop_reason="model_error",
                evaluated=False,
                appropriate=None,
            ),
            case(
                should_abstain=False,
                evidence_docs=[],
                stop_reason="tool_limit",
                evaluated=False,
                appropriate=None,
            ),
        ]
    )

    assert result["answerable_cases"] == 4
    assert result["answerable_stops_evaluated"] == 2
    assert result["answerable_stops_skipped"] == 2
    assert result["answerable_stops_skipped_by_reason"] == {
        "model_error": 1,
        "tool_limit": 1,
    }
    assert result["answerable_stop_evaluation_rate"] == 0.5
    assert result["answerable_complete_stops"] == 1
    assert result["answerable_premature_stops"] == 1
    assert result["premature_stop_rate"] == 0.5
    assert result["final_answer_quality_evaluated"] is False


def test_empty_summary_uses_null_rates() -> None:
    result = summarize_abstention([])

    assert result["abstention_cases"] == 0
    assert result["correct_abstention_rate"] is None
    assert result["premature_stop_rate"] is None
    assert result["answerable_stop_evaluation_rate"] is None



def test_abstention_summary_uses_production_stop_decision_contract() -> None:
    no_answer = {"expected_docs": [], "should_abstain": True}
    answerable = {"expected_docs": ["guide.md"], "should_abstain": False}

    correct_abstention = asdict(
        score_stop_decision([], no_answer, "model_finished")
    )
    evidence_leakage = asdict(
        score_stop_decision(["unrelated.md"], no_answer, "model_finished")
    )
    premature_stop = asdict(
        score_stop_decision([], answerable, "model_finished")
    )

    result = summarize_abstention(
        [
            {
                "should_abstain": True,
                "evidence_docs": [],
                "stop": correct_abstention,
            },
            {
                "should_abstain": True,
                "evidence_docs": ["unrelated.md"],
                "stop": evidence_leakage,
            },
            {
                "should_abstain": False,
                "evidence_docs": [],
                "stop": premature_stop,
            },
        ]
    )

    assert result["correct_abstentions"] == 1
    assert result["abstentions_with_evidence"] == 1
    assert result["answerable_premature_stops"] == 1
