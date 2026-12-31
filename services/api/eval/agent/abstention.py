"""Deterministic analysis of abstention and premature-stop behavior.

These metrics describe the evidence/trajectory stage only. They do not inspect
the final natural-language answer and must not be interpreted as answer quality.
"""

from collections.abc import Sequence
from typing import Any


def summarize_abstention(cases: Sequence[dict[str, Any]]) -> dict[str, Any]:
    """Classify abstention and evidence-completion outcomes per case."""
    abstention_cases = [case for case in cases if case.get("should_abstain") is True]
    answerable_cases = [case for case in cases if case.get("should_abstain") is not True]

    correct_abstentions = 0
    abstentions_with_evidence = 0
    abstentions_not_completed = 0
    answerable_stops_evaluated = 0
    answerable_stops_skipped_by_reason: dict[str, int] = {}
    answerable_complete_stops = 0
    answerable_premature_stops = 0

    for case in abstention_cases:
        evidence_docs = case.get("evidence_docs", [])
        stop = case.get("stop", {})
        if evidence_docs:
            abstentions_with_evidence += 1
        elif stop.get("stop_reason") == "model_finished" and stop.get("appropriate") is True:
            correct_abstentions += 1
        else:
            abstentions_not_completed += 1

    for case in answerable_cases:
        stop = case.get("stop", {})
        if not stop.get("evaluated"):
            reason = str(stop.get("stop_reason") or "unknown")
            answerable_stops_skipped_by_reason[reason] = (
                answerable_stops_skipped_by_reason.get(reason, 0) + 1
            )
            continue
        answerable_stops_evaluated += 1
        if stop.get("appropriate") is True:
            answerable_complete_stops += 1
        elif stop.get("appropriate") is False:
            answerable_premature_stops += 1

    return {
        "abstention_cases": len(abstention_cases),
        "correct_abstentions": correct_abstentions,
        "correct_abstention_rate": round(
            correct_abstentions / len(abstention_cases), 3
        )
        if abstention_cases
        else None,
        "abstentions_with_evidence": abstentions_with_evidence,
        "abstentions_not_completed": abstentions_not_completed,
        "answerable_cases": len(answerable_cases),
        "answerable_stops_evaluated": answerable_stops_evaluated,
        "answerable_stops_skipped": len(answerable_cases) - answerable_stops_evaluated,
        "answerable_stops_skipped_by_reason": answerable_stops_skipped_by_reason,
        "answerable_stop_evaluation_rate": round(
            answerable_stops_evaluated / len(answerable_cases), 3
        )
        if answerable_cases
        else None,
        "answerable_complete_stops": answerable_complete_stops,
        "answerable_premature_stops": answerable_premature_stops,
        "premature_stop_rate": round(
            answerable_premature_stops / answerable_stops_evaluated, 3
        )
        if answerable_stops_evaluated
        else None,
        "final_answer_quality_evaluated": False,
    }
