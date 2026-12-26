"""Research Agent 轨迹评测的纯函数测试，不调用模型或数据库。"""

import pytest
from eval.agent.trajectory import score, summarize


def tool(name: str, target: str = "", error: bool = False) -> dict[str, object]:
    return {"kind": "tool", "tool": name, "target": target, "error": error}


def test_success_and_efficiency() -> None:
    expected = {"expected_docs": ["guide.md", "api.md"], "max_tools": 2}
    result = score(
        [tool("search", "guide"), tool("read_section", "API")],
        ["guide.md", "api.md"],
        expected,
    )

    assert result.success
    assert result.efficient
    assert result.failure is None
    assert result.found_docs == 2


def test_success_can_still_be_inefficient() -> None:
    expected = {"expected_docs": ["guide.md"], "max_tools": 2}
    result = score(
        [tool("search", "first"), tool("search", "second"), tool("read_section", "Overview")],
        ["guide.md"],
        expected,
    )

    assert result.success
    assert not result.efficient


def test_duplicate_calls_are_counted_after_first_occurrence() -> None:
    expected = {"expected_docs": ["guide.md"], "max_tools": 5}
    result = score(
        [
            tool("search", "Refund"),
            tool("search", " refund  "),
            tool("search", "REFUND"),
        ],
        ["guide.md"],
        expected,
    )

    assert result.repeat_calls == 2
    assert result.dispatch_attempts == 1
    assert not result.efficient


def test_runtime_repeat_marker_is_counted_even_when_frontend_hides_it() -> None:
    expected = {"expected_docs": ["guide.md"], "max_tools": 5}
    result = score(
        [tool("search", "Refund"), {**tool("search", "Refund"), "repeated": True}],
        ["guide.md"],
        expected,
    )

    assert result.tools == 2
    assert result.dispatch_attempts == 1
    assert result.repeat_calls == 1


def test_tool_errors_and_error_rate_are_reported() -> None:
    expected = {"expected_docs": ["guide.md"]}
    result = score(
        [tool("search", "one", error=True), tool("read_section", "two", error=True)],
        [],
        expected,
    )

    assert result.tool_errors == 2
    assert result.failure == "tool_errors"


def test_limit_is_failure_even_when_all_expected_documents_were_found() -> None:
    expected = {"expected_docs": ["guide.md"]}
    result = score([tool("search", "guide"), {"kind": "limit"}], ["guide.md"], expected)

    assert result.limit_hit
    assert not result.success
    assert result.failure == "hit_limit"


def test_missing_documents_and_no_tool_failures() -> None:
    expected = {"expected_docs": ["guide.md"]}
    assert score([], [], expected).failure == "no_tools"
    assert score([tool("search", "unrelated")], [], expected).failure == "missed_docs"


def test_abstention_succeeds_when_no_evidence_is_returned() -> None:
    expected = {"expected_docs": [], "should_abstain": True}
    result = score([], [], expected)

    assert result.success
    assert result.efficient
    assert result.expected_docs == 0
    assert result.failure is None


def test_abstention_fails_when_evidence_is_returned() -> None:
    expected = {"expected_docs": [], "should_abstain": True}
    result = score([tool("search", "question")], ["unrelated.md"], expected)

    assert not result.success
    assert result.failure == "unexpected_evidence"


@pytest.mark.parametrize(
    "expected",
    [
        {"expected_docs": [], "should_abstain": False},
        {"expected_docs": ["guide.md"], "should_abstain": True},
    ],
)
def test_invalid_expected_document_contract_is_rejected(expected: dict[str, object]) -> None:
    with pytest.raises(ValueError):
        score([], [], expected)


def test_summary_reports_quality_and_reliability_metrics() -> None:
    expected = {"expected_docs": ["guide.md"]}
    good = score([tool("search", "guide")], ["guide.md"], expected)
    bad = score(
        [tool("search", "same"), tool("read_section", "section", error=True)],
        [],
        expected,
    )
    looping = score(
        [tool("search", "same"), {**tool("search", "same"), "repeated": True}],
        [],
        expected,
    )
    summary = summarize([good, bad, looping])

    assert summary["questions"] == 3
    assert summary["success_rate"] == 0.333
    assert summary["doc_recall"] == 0.333
    assert summary["total_tools"] == 5
    assert summary["tool_dispatch_attempts"] == 4
    assert summary["tool_error_rate"] == 0.25
    assert summary["repeat_call_rate"] == 0.2
    assert summary["failures"]["tool_errors"] == 1
    assert summary["failures"]["looping"] == 1


def test_empty_summary_has_safe_zero_values() -> None:
    summary = summarize([])

    assert summary["questions"] == 0
    assert summary["success_rate"] == 0.0
    assert summary["doc_recall"] is None
    assert summary["failures"]["no_tools"] == 0
