"""Judge calibration comparison tests; no model or database calls."""

import pytest
from eval.agent.calibration import DIMENSIONS, summarize_calibration


def _record(sample_id: str, human: int, judge: int) -> dict[str, object]:
    return {
        "sample_id": sample_id,
        "human_scores": {dimension: human for dimension in DIMENSIONS},
        "judge_scores": {dimension: judge for dimension in DIMENSIONS},
    }


def test_calibration_reports_dimension_level_agreement_without_total_score() -> None:
    result = summarize_calibration([_record("a1", 4, 4), _record("a2", 3, 4)])

    assert result["samples"] == 2
    assert result["dimensions"]["correctness"] == {
        "samples": 2,
        "exact_agreement_rate": 0.5,
        "within_one_rate": 1.0,
        "mean_absolute_error": 0.5,
        "mean_human_score": 3.5,
        "mean_judge_score": 4.0,
    }
    assert "overall_score" not in result


def test_empty_calibration_has_no_agreement_claim() -> None:
    result = summarize_calibration([])

    assert result["samples"] == 0
    assert result["dimensions"]["correctness"]["exact_agreement_rate"] is None


def test_calibration_rejects_duplicate_sample_ids() -> None:
    with pytest.raises(ValueError, match="duplicate"):
        summarize_calibration([_record("a1", 4, 4), _record("a1", 3, 4)])


def test_calibration_requires_all_dimensions() -> None:
    record = _record("a1", 4, 4)
    record["human_scores"] = {"correctness": 4}

    with pytest.raises(ValueError, match="exactly"):
        summarize_calibration([record])


@pytest.mark.parametrize("score", [0, 6, True, 3.5, "4"])
def test_calibration_rejects_scores_outside_integer_one_to_five(score: object) -> None:
    record = _record("a1", 4, 4)
    record["judge_scores"] = {dimension: score for dimension in DIMENSIONS}

    with pytest.raises(ValueError, match="integer from 1 to 5"):
        summarize_calibration([record])
