"""人工复核后的 Research Agent Bad Case 注册表。

只收录已脱敏、已确认根因并写明期望行为的案例；原始日志和用户标识不得进入仓库。
"""

import json
from datetime import date
from pathlib import Path
from typing import Any

SOURCES = {"production_trace", "user_feedback", "manual_reproduction"}
FAILURE_MODES = {
    "tool_loop",
    "missed_evidence",
    "bad_abstention",
    "unsupported_answer",
    "invalid_citation",
    "tool_error",
    "other",
}


def load_bad_cases(path: Path, *, existing_ids: set[str] | None = None) -> list[dict[str, Any]]:
    """加载并校验已复核案例；返回可直接交给 Agent eval runner 的样本。"""
    try:
        manifest = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise ValueError(f"cannot read Bad Case registry {path}: {exc}") from exc

    if not isinstance(manifest, dict) or manifest.get("version") != 1:
        raise ValueError("Bad Case registry must be an object with version=1")
    cases = manifest.get("cases")
    if not isinstance(cases, list):
        raise ValueError("Bad Case registry 'cases' must be a list")

    seen = set(existing_ids or ())
    samples: list[dict[str, Any]] = []
    for index, case in enumerate(cases):
        label = f"bad_cases.json:cases[{index}]"
        if not isinstance(case, dict):
            raise ValueError(f"{label} must be an object")
        case_id = case.get("id")
        if not isinstance(case_id, str) or not case_id.startswith("bc-"):
            raise ValueError(f"{label}.id must start with 'bc-'")
        if case_id in seen:
            raise ValueError(f"{label}: duplicate sample id {case_id!r}")
        seen.add(case_id)

        if case.get("status") != "reviewed":
            raise ValueError(f"{label}: only status='reviewed' cases can enter regression")
        if case.get("sanitized") is not True:
            raise ValueError(f"{label}: sanitized must be true")
        if case.get("source") not in SOURCES:
            raise ValueError(f"{label}: unsupported source")
        if case.get("failure_mode") not in FAILURE_MODES:
            raise ValueError(f"{label}: unsupported failure_mode")
        observed_at = case.get("observed_at")
        if not isinstance(observed_at, str):
            raise ValueError(f"{label}.observed_at must be an ISO date")
        try:
            date.fromisoformat(observed_at)
        except ValueError as exc:
            raise ValueError(f"{label}.observed_at must be an ISO date") from exc
        for field in ("root_cause", "expected_behavior"):
            if not isinstance(case.get(field), str) or not case[field].strip():
                raise ValueError(f"{label}.{field} must be a non-empty string")

        sample = case.get("sample")
        if not isinstance(sample, dict):
            raise ValueError(f"{label}.sample must be an object")
        if sample.get("id") != case_id:
            raise ValueError(f"{label}.sample.id must match case id")
        if not isinstance(sample.get("question"), str) or not sample["question"].strip():
            raise ValueError(f"{label}.sample.question must be non-empty")
        expected_docs = sample.get("expected_docs")
        should_abstain = sample.get("should_abstain") is True
        if not isinstance(expected_docs, list) or any(
            not isinstance(doc, str) or not doc for doc in expected_docs
        ):
            raise ValueError(f"{label}.sample.expected_docs must be a list of document names")
        if (should_abstain and expected_docs) or (not should_abstain and not expected_docs):
            raise ValueError(
                f"{label}.sample must have expected_docs, or should_abstain=true with no docs"
            )
        max_tools = sample.get("max_tools", 6)
        if not isinstance(max_tools, int) or isinstance(max_tools, bool) or max_tools < 0:
            raise ValueError(f"{label}.sample.max_tools must be a non-negative integer")
        for field in ("allowed_tools", "tags"):
            value = sample.get(field, [])
            if not isinstance(value, list) or any(not isinstance(item, str) for item in value):
                raise ValueError(f"{label}.sample.{field} must be a list of strings")

        row = dict(sample)
        row["_bad_case"] = {
            "source": case["source"],
            "failure_mode": case["failure_mode"],
            "root_cause": case["root_cause"],
            "expected_behavior": case["expected_behavior"],
            "observed_at": observed_at,
        }
        samples.append(row)

    return samples
