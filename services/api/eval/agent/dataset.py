"""Research Agent regression dataset selection (pure, deterministic, no I/O)."""

from collections.abc import Sequence
from typing import Any

DATASET_NAMES = ("baseline", "bad_cases", "all")


def select_samples(
    baseline: Sequence[dict[str, Any]],
    bad_cases: Sequence[dict[str, Any]],
    *,
    dataset: str = "all",
    max_samples: int | None = None,
) -> list[dict[str, Any]]:
    """Select a stable prefix of the requested dataset.

    The caller loads and validates the source files. This function only selects
    samples, so its behavior can be tested without a database or model provider.
    """
    if dataset not in DATASET_NAMES:
        raise ValueError(f"dataset must be one of: {', '.join(DATASET_NAMES)}")
    if max_samples is not None and (
        isinstance(max_samples, bool) or not isinstance(max_samples, int) or max_samples < 1
    ):
        raise ValueError("max_samples must be a positive integer")

    if dataset == "baseline":
        selected = list(baseline)
    elif dataset == "bad_cases":
        selected = list(bad_cases)
    else:
        selected = [*baseline, *bad_cases]

    return selected[:max_samples] if max_samples is not None else selected
