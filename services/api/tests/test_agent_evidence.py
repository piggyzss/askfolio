"""Evidence coverage evaluator tests; no model or database calls."""

import pytest

from eval.agent.evidence import score_evidence, summarize_evidence


def _sample() -> dict[str, object]:
    return {
        "required_facts": [
            {"id": "f1", "supporting_docs": ["day02.md"]},
            {"id": "f2", "supporting_docs": ["sse.md", "streaming.md"]},
        ]
    }


def test_evidence_score_counts_fact_when_any_acceptable_document_is_found() -> None:
    result = score_evidence(["day02.md"], _sample())

    assert result is not None
    assert result.required_facts == 2
    assert result.supported_facts == 1
    assert result.unsupported_facts == 1
    assert result.coverage_rate == 0.5
    assert result.fact_details[0]["matched_docs"] == ["day02.md"]
    assert result.fact_details[1]["covered"] is False


def test_evidence_score_ignores_duplicate_evidence_document_names() -> None:
    result = score_evidence(["day02.md", "day02.md"], _sample())

    assert result is not None
    assert result.supported_facts == 1


def test_unannotated_sample_is_not_scored() -> None:
    assert score_evidence(["day02.md"], {"id": "a1"}) is None


def test_empty_annotations_have_no_coverage_rate() -> None:
    result = score_evidence([], {"required_facts": []})

    assert result is not None
    assert result.coverage_rate is None
    assert summarize_evidence([result])["supporting_doc_coverage_rate"] is None


def test_invalid_fact_annotation_is_rejected() -> None:
    with pytest.raises(ValueError, match="supporting_docs"):
        score_evidence(
            [],
            {"required_facts": [{"id": "f1", "supporting_docs": []}]},
        )


def test_duplicate_fact_ids_are_rejected() -> None:
    with pytest.raises(ValueError, match="duplicate"):
        score_evidence(
            [],
            {
                "required_facts": [
                    {"id": "f1", "supporting_docs": ["a.md"]},
                    {"id": "f1", "supporting_docs": ["b.md"]},
                ]
            },
        )


def test_evidence_summary_aggregates_fact_counts_not_sample_rates() -> None:
    first = score_evidence(["day02.md"], _sample())
    second = score_evidence(["day02.md", "sse.md"], _sample())
    assert first is not None and second is not None

    summary = summarize_evidence([first, second])

    assert summary == {
        "samples_evaluated": 2,
        "required_facts": 4,
        "supported_facts": 3,
        "unsupported_facts": 1,
        "supporting_doc_coverage_rate": 0.75,
    }
