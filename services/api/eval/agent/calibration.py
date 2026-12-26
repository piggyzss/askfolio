"""Compare LLM Judge ratings with independently assigned human ratings.

This module is deterministic and does not call a model. Human scores must be
entered only after reviewing the answer and evidence against the shared rubric.
"""

import argparse
import json
from collections.abc import Sequence
from pathlib import Path
from typing import Any

DIMENSIONS = ("correctness", "completeness", "faithfulness", "citation_accuracy")


def _validated_scores(value: object, *, sample_id: str, label: str) -> dict[str, int]:
    if not isinstance(value, dict) or set(value) != set(DIMENSIONS):
        raise ValueError(f"{label} scores for {sample_id} must contain exactly {DIMENSIONS}")
    scores: dict[str, int] = {}
    for dimension in DIMENSIONS:
        score = value[dimension]
        if isinstance(score, bool) or not isinstance(score, int) or not 1 <= score <= 5:
            raise ValueError(f"{label} {dimension} score for {sample_id} must be an integer from 1 to 5")
        scores[dimension] = score
    return scores


def summarize_calibration(records: Sequence[dict[str, Any]]) -> dict[str, Any]:
    """Summarize per-dimension agreement; never collapse dimensions into one score.

    Each record contains sample_id, human_scores, and judge_scores. Both score
    objects must contain the four rubric dimensions, each rated from 1 to 5.
    """
    sample_ids: set[str] = set()
    pairs: dict[str, list[tuple[int, int]]] = {dimension: [] for dimension in DIMENSIONS}
    for record in records:
        sample_id = record.get("sample_id")
        if not isinstance(sample_id, str) or not sample_id:
            raise ValueError("each calibration record must have a non-empty sample_id")
        if sample_id in sample_ids:
            raise ValueError(f"duplicate calibration sample_id: {sample_id}")
        sample_ids.add(sample_id)
        human = _validated_scores(record.get("human_scores"), sample_id=sample_id, label="human")
        judge = _validated_scores(record.get("judge_scores"), sample_id=sample_id, label="judge")
        for dimension in DIMENSIONS:
            pairs[dimension].append((human[dimension], judge[dimension]))

    dimension_results: dict[str, dict[str, int | float | None]] = {}
    for dimension, values in pairs.items():
        count = len(values)
        if not count:
            dimension_results[dimension] = {
                "samples": 0,
                "exact_agreement_rate": None,
                "within_one_rate": None,
                "mean_absolute_error": None,
                "mean_human_score": None,
                "mean_judge_score": None,
            }
            continue
        errors = [abs(human - judge) for human, judge in values]
        dimension_results[dimension] = {
            "samples": count,
            "exact_agreement_rate": round(sum(error == 0 for error in errors) / count, 3),
            "within_one_rate": round(sum(error <= 1 for error in errors) / count, 3),
            "mean_absolute_error": round(sum(errors) / count, 3),
            "mean_human_score": round(sum(human for human, _ in values) / count, 3),
            "mean_judge_score": round(sum(judge for _, judge in values) / count, 3),
        }

    return {"samples": len(sample_ids), "dimensions": dimension_results}


def main() -> None:
    """Read human/Judge score pairs and print a calibration summary."""
    parser = argparse.ArgumentParser(description="Compare human ratings with LLM Judge scores")
    parser.add_argument("input", type=Path, help="JSON file containing a records array")
    args = parser.parse_args()
    payload = json.loads(args.input.read_text(encoding="utf-8"))
    if not isinstance(payload, dict) or not isinstance(payload.get("records"), list):
        raise ValueError("calibration input must be an object with a records array")
    records = payload["records"]
    if not all(isinstance(record, dict) for record in records):
        raise ValueError("every calibration record must be an object")
    print(json.dumps(summarize_calibration(records), ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
