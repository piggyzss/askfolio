"""最终答案引用结构评测的纯函数测试。"""

import pytest

from eval.agent.answers import score_citations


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
