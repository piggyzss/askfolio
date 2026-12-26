"""Structured answer-judge contract tests; no model or database calls."""

import json
from pathlib import Path

import pytest
from eval.agent.judge import parse_judge_result, summarize_judges
from pydantic import ValidationError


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


def test_parse_judge_result_rejects_citation_not_present_in_answer() -> None:
    with pytest.raises(ValueError, match="citation not present in the answer"):
        parse_judge_result(
            json.dumps(_payload()),
            ["a9-f1", "a9-f2"],
            [1],
            answer_citation_numbers=[],
        )


def test_parse_judge_result_enforces_dimension_score_range() -> None:
    payload = _payload()
    payload["faithfulness"] = {"score": 6, "rationale": "Out of range."}

    with pytest.raises(ValidationError):
        parse_judge_result(json.dumps(payload), ["a9-f1", "a9-f2"], [1])


def test_judge_summary_keeps_dimensions_separate_and_aggregates_fact_coverage() -> None:
    result = parse_judge_result(json.dumps(_payload()), ["a9-f1", "a9-f2"], [1])

    summary = summarize_judges([result])

    assert summary["answers_judged"] == 1
    assert summary["dimension_scores"] == {
        "correctness": 5.0,
        "completeness": 4.0,
        "faithfulness": 5.0,
        "citation_accuracy": 4.0,
    }
    assert summary["required_facts"] == 2
    assert summary["covered_facts"] == 2
    assert summary["fact_coverage_rate"] == 1.0
    assert summary["unsupported_claims"] == 0


def test_answer_annotations_are_well_formed_and_reference_expected_documents() -> None:
    dataset = Path(__file__).parents[1] / "eval" / "agent" / "questions.jsonl"
    questions = [json.loads(line) for line in dataset.read_text().splitlines() if line.strip()]
    annotated = [
        item
        for item in questions
        if not item.get("should_abstain")
        and isinstance(item.get("expected_answer"), str)
        and isinstance(item.get("required_facts"), list)
    ]
    answerable = [item for item in questions if not item.get("should_abstain")]

    assert {item["id"] for item in annotated} == {item["id"] for item in answerable}
    assert all(item["expected_docs"] == [] for item in questions if item.get("should_abstain"))
    for item in annotated:
        assert item["expected_answer"]
        fact_ids = [fact["id"] for fact in item["required_facts"]]
        assert len(fact_ids) == len(set(fact_ids))
        assert item["required_facts"]
        assert all(
            set(fact["supporting_docs"]).issubset(set(item["expected_docs"]))
            for fact in item["required_facts"]
        )
