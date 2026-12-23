"""最终答案引用结构评测的纯函数测试。"""

from eval.agent.answers import score_citations, summarize_citations


def test_all_citations_reference_available_sources() -> None:
    score = score_citations("Refunds take three days [1][2].", [1, 2])

    assert score.citations == 2
    assert score.valid_citations == 2
    assert score.invalid_citations == 0
    assert score.reference_validity_rate == 1.0


def test_unknown_citation_is_invalid_and_does_not_cover_the_unit() -> None:
    score = score_citations("Refunds take three days [9].", [1, 2])

    assert score.invalid_citations == 1
    assert score.reference_validity_rate == 0.0
    assert score.cited_units == 0
    assert score.uncited_units == 1


def test_coverage_counts_paragraphs_and_each_list_item() -> None:
    answer = """Summary [1].

- Created [1]
- Paid
- Shipped [2]
"""
    score = score_citations(answer, [1, 2])

    assert score.citation_units == 4
    assert score.cited_units == 3
    assert score.uncited_units == 1
    assert score.coverage_rate == 0.75


def test_headings_and_fenced_code_are_not_citation_units() -> None:
    answer = """# Answer

The answer is 42 [1].

```text
Example citation [99]
```
"""
    score = score_citations(answer, [1])

    assert score.citations == 1
    assert score.citation_units == 1
    assert score.coverage_rate == 1.0


def test_empty_answer_has_no_evaluable_citation_metrics() -> None:
    score = score_citations("", [])

    assert score.citations == 0
    assert score.reference_validity_rate is None
    assert score.coverage_rate is None


def test_answer_without_citations_has_zero_coverage() -> None:
    score = score_citations("A plain answer without sources.", [1])

    assert score.reference_validity_rate is None
    assert score.coverage_rate == 0.0
    assert score.uncited_units == 1


def test_non_positive_source_numbers_are_not_valid_references() -> None:
    score = score_citations("A claim [0].", [0, -1, 1])

    assert score.invalid_citations == 1
    assert score.reference_validity_rate == 0.0



def test_summary_aggregates_counts_before_calculating_rates() -> None:
    scores = [
        score_citations("A [1]. B [1].", [1]),
        score_citations("C [2]. D without citation.", [2]),
    ]

    summary = summarize_citations(scores)

    assert summary["answers_evaluated"] == 2
    assert summary["citations_checked"] == 3
    assert summary["valid_citations"] == 3
    assert summary["reference_validity_rate"] == 1.0
    assert summary["citation_units"] == 4
    assert summary["cited_units"] == 3
    assert summary["coverage_rate"] == 0.75


def test_empty_summary_keeps_rates_undefined() -> None:
    summary = summarize_citations([])

    assert summary["answers_evaluated"] == 0
    assert summary["reference_validity_rate"] is None
    assert summary["coverage_rate"] is None
