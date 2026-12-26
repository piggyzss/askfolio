"""Research Agent dataset selection tests; no database or model calls."""

import json
from pathlib import Path

import pytest
from eval.agent.dataset import select_samples

BASELINE = [{"id": "a1"}, {"id": "a2"}]
BAD_CASES = [{"id": "bc-001"}]


def test_selects_baseline_only() -> None:
    assert select_samples(BASELINE, BAD_CASES, dataset="baseline") == BASELINE


def test_selects_reviewed_bad_cases_only() -> None:
    assert select_samples(BASELINE, BAD_CASES, dataset="bad_cases") == BAD_CASES


def test_all_keeps_baseline_then_bad_case_order() -> None:
    assert select_samples(BASELINE, BAD_CASES) == [*BASELINE, *BAD_CASES]


def test_max_samples_limits_selected_prefix() -> None:
    assert select_samples(BASELINE, BAD_CASES, max_samples=2) == BASELINE


def test_empty_bad_case_dataset_is_empty() -> None:
    assert select_samples(BASELINE, [], dataset="bad_cases") == []


@pytest.mark.parametrize("dataset", ["", "unknown", "Baseline"])
def test_unknown_dataset_is_rejected(dataset: str) -> None:
    with pytest.raises(ValueError, match="dataset"):
        select_samples(BASELINE, BAD_CASES, dataset=dataset)


@pytest.mark.parametrize("max_samples", [0, -1, True, 1.5])
def test_invalid_sample_limit_is_rejected(max_samples: int) -> None:
    with pytest.raises(ValueError, match="max_samples"):
        select_samples(BASELINE, BAD_CASES, max_samples=max_samples)


def test_baseline_contains_a_contract_valid_abstention_case() -> None:
    path = Path(__file__).parents[1] / "eval" / "agent" / "questions.jsonl"
    samples = [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line]
    abstentions = [sample for sample in samples if sample.get("should_abstain") is True]

    assert len(samples) == 11
    assert len(abstentions) == 1
    assert abstentions[0]["id"] == "a11"
    assert abstentions[0]["expected_docs"] == []
