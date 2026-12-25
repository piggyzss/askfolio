"""Evidence coverage evaluator tests; no model or database calls."""

import json
from pathlib import Path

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
        "span_annotated_facts": 0,
        "span_supported_facts": 0,
        "evidence_span_coverage_rate": None,
    }



def test_evidence_span_coverage_requires_full_annotated_range() -> None:
    sample = {
        "required_facts": [
            {
                "id": "f1",
                "supporting_docs": ["day02.md"],
                "supporting_spans": [
                    {"filename": "day02.md", "char_start": 100, "char_end": 120}
                ],
            }
        ]
    }

    covered = score_evidence(
        ["day02.md"],
        sample,
        evidence_spans=[
            {"filename": "day02.md", "char_start": 90, "char_end": 125}
        ],
    )
    partial = score_evidence(
        ["day02.md"],
        sample,
        evidence_spans=[
            {"filename": "day02.md", "char_start": 105, "char_end": 125}
        ],
    )

    assert covered is not None and partial is not None
    assert covered.span_annotated_facts == 1
    assert covered.span_supported_facts == 1
    assert covered.span_coverage_rate == 1.0
    assert covered.fact_details[0]["span_covered"] is True
    assert partial.span_supported_facts == 0
    assert partial.span_coverage_rate == 0.0


def test_span_coverage_ignores_facts_without_span_annotations() -> None:
    result = score_evidence(["day02.md"], _sample())

    assert result is not None
    assert result.span_annotated_facts == 0
    assert result.span_supported_facts == 0
    assert result.span_coverage_rate is None


def test_invalid_supporting_span_is_rejected() -> None:
    with pytest.raises(ValueError, match="supporting_spans"):
        score_evidence(
            ["day02.md"],
            {
                "required_facts": [
                    {
                        "id": "f1",
                        "supporting_docs": ["day02.md"],
                        "supporting_spans": [
                            {"filename": "day02.md", "char_start": 20, "char_end": 10}
                        ],
                    }
                ]
            },
        )


def test_evidence_summary_aggregates_annotated_span_counts() -> None:
    result = score_evidence(
        ["day02.md"],
        {
            "required_facts": [
                {
                    "id": "f1",
                    "supporting_docs": ["day02.md"],
                    "supporting_spans": [
                        {"filename": "day02.md", "char_start": 100, "char_end": 120}
                    ],
                },
                {"id": "f2", "supporting_docs": ["day02.md"]},
            ]
        },
        evidence_spans=[
            {"filename": "day02.md", "char_start": 90, "char_end": 125}
        ],
    )
    assert result is not None

    summary = summarize_evidence([result])

    assert summary["span_annotated_facts"] == 1
    assert summary["span_supported_facts"] == 1
    assert summary["evidence_span_coverage_rate"] == 1.0



def test_dataset_supporting_spans_match_canonical_corpus_ranges() -> None:
    api_root = Path(__file__).resolve().parents[1]
    dataset = api_root / "eval" / "agent" / "questions.jsonl"
    corpus = api_root / "eval" / "corpus"
    questions = [
        json.loads(line)
        for line in dataset.read_text(encoding="utf-8").splitlines()
        if line.strip()
    ]

    assert questions
    answerable_questions = [question for question in questions if not question.get("should_abstain")]
    abstention_questions = [question for question in questions if question.get("should_abstain")]
    assert answerable_questions
    assert all(question.get("expected_docs") == [] for question in abstention_questions)

    for question in answerable_questions:
        evidence_spans: list[dict[str, object]] = []
        annotated_facts = 0
        for fact in question["required_facts"]:
            spans = fact.get("supporting_spans")
            if spans is None:
                continue
            annotated_facts += 1
            for span in spans:
                assert span["filename"] in fact["supporting_docs"]
                source = (corpus / span["filename"]).read_text(encoding="utf-8")
                start = span["char_start"]
                end = span["char_end"]
                assert 0 <= start < end <= len(source)
                assert source[start:end] == span["quote"]
                evidence_spans.append(span)

        assert annotated_facts > 0, question["id"]
        result = score_evidence(
            [span["filename"] for span in evidence_spans],
            question,
            evidence_spans=evidence_spans,
        )
        assert result is not None
        assert result.span_annotated_facts == annotated_facts
        assert result.span_supported_facts == annotated_facts
