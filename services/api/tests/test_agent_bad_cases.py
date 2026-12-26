"""人工复核 Bad Case 注册表的契约测试，不调用模型或数据库。"""

import json

import pytest
from eval.agent.bad_cases import load_bad_cases


def write_registry(tmp_path, cases):
    path = tmp_path / "bad_cases.json"
    path.write_text(json.dumps({"version": 1, "cases": cases}), encoding="utf-8")
    return path


def valid_case():
    return {
        "id": "bc-001",
        "status": "reviewed",
        "sanitized": True,
        "source": "manual_reproduction",
        "observed_at": "2026-12-24",
        "failure_mode": "missed_evidence",
        "root_cause": "The agent stopped before reading the relevant section.",
        "expected_behavior": "Read the relevant section before returning evidence.",
        "sample": {
            "id": "bc-001",
            "question": "Where is the retry policy documented?",
            "expected_docs": ["errors.md"],
            "max_tools": 4,
            "allowed_tools": ["search", "read_section"],
            "tags": ["regression", "retrieval"],
        },
    }


def test_empty_registry_is_valid(tmp_path):
    path = write_registry(tmp_path, [])

    assert load_bad_cases(path) == []


def test_reviewed_sanitized_case_becomes_an_eval_sample(tmp_path):
    path = write_registry(tmp_path, [valid_case()])

    samples = load_bad_cases(path, existing_ids={"a1", "a2"})

    assert len(samples) == 1
    assert samples[0]["id"] == "bc-001"
    assert samples[0]["_bad_case"]["failure_mode"] == "missed_evidence"
    assert samples[0]["expected_docs"] == ["errors.md"]


@pytest.mark.parametrize(
    ("change", "message"),
    [
        ({"status": "candidate"}, "status='reviewed'"),
        ({"sanitized": False}, "sanitized"),
        ({"source": "raw_log"}, "source"),
        ({"failure_mode": "unknown"}, "failure_mode"),
        ({"root_cause": ""}, "root_cause"),
        ({"expected_behavior": ""}, "expected_behavior"),
    ],
)
def test_unreviewed_or_incomplete_case_is_rejected(tmp_path, change, message):
    case = valid_case()
    case.update(change)

    with pytest.raises(ValueError, match=message):
        load_bad_cases(write_registry(tmp_path, [case]))


def test_duplicate_ids_against_existing_dataset_are_rejected(tmp_path):
    with pytest.raises(ValueError, match="duplicate"):
        load_bad_cases(write_registry(tmp_path, [valid_case()]), existing_ids={"bc-001"})


def test_case_id_must_match_sample_id(tmp_path):
    case = valid_case()
    case["sample"]["id"] = "bc-other"

    with pytest.raises(ValueError, match="sample.id"):
        load_bad_cases(write_registry(tmp_path, [case]))


def test_abstention_case_requires_empty_expected_docs(tmp_path):
    case = valid_case()
    case["sample"]["should_abstain"] = True

    with pytest.raises(ValueError, match="should_abstain"):
        load_bad_cases(write_registry(tmp_path, [case]))
