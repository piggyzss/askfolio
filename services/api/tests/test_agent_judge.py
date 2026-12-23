"""Structured answer-judge contract tests; no model or database calls."""

import json

import pytest
from pydantic import ValidationError

from eval.agent.judge import parse_judge_result


def _payload() -> dict[str, object]:
    return {
        "correctness": {"score": 5, "rationale": "The conclusion matches the reference."},
        "completeness": {"score": 4, "rationale": "One minor detail is omitted."},
        "faithfulness": {"score": 5, "rationale": "Claims are supported by evidence."},
        "citation_accuracy": {"score": 4, "rationale": "The cited source supports the main claim."},
        "facts": [
            {
                "fact_id": "a9-f1",
                "covered": True,
                "supporting_citations": [1],
                "rationale": "The answer explains lease expiry.",
            },
            {
                "fact_id": "a9-f2",
                "covered": True,
                "supporting_citations": [1],
                "rationale": "The answer explains the fencing token.",
            },
        ],
        "unsupported_claims": [],
    }


def test_parse_judge_result_accepts_complete_fact_and_source_contract() -> None:
    result = parse_judge_result(json.dumps(_payload()), ["a9-f1", "a9-f2"], [1])

    assert result.correctness.score == 5
    assert [fact.fact_id for fact in result.facts] == ["a9-f1", "a9-f2"]


def test_parse_judge_result_rejects_missing_required_fact() -> None:
    payload = _payload()
    payload["facts"] = payload["facts"][:1]  # type: ignore[index]

    with pytest.raises(ValueError, match="every required fact exactly once"):
        parse_judge_result(json.dumps(payload), ["a9-f1", "a9-f2"], [1])


def test_parse_judge_result_rejects_duplicate_fact_ids() -> None:
    payload = _payload()
    facts = payload["facts"]
    assert isinstance(facts, list)
    facts[1] = {**facts[0], "fact_id": "a9-f1"}

    with pytest.raises(ValueError, match="every required fact exactly once"):
        parse_judge_result(json.dumps(payload), ["a9-f1", "a9-f2"], [1])


def test_parse_judge_result_rejects_unknown_citation_number() -> None:
    payload = _payload()
    facts = payload["facts"]
    assert isinstance(facts, list)
    facts[0] = {**facts[0], "supporting_citations": [9]}

    with pytest.raises(ValueError, match="unknown source"):
        parse_judge_result(json.dumps(payload), ["a9-f1", "a9-f2"], [1])


def test_parse_judge_result_enforces_dimension_score_range() -> None:
    payload = _payload()
    payload["faithfulness"] = {"score": 6, "rationale": "Out of range."}

    with pytest.raises(ValidationError):
        parse_judge_result(json.dumps(payload), ["a9-f1", "a9-f2"], [1])
