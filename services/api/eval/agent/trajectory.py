"""一次智能体运行的轨迹 → 指标 + 失败原因 (纯函数, 不碰数据库、不调模型).

轨迹 = 按时间排好的一串步骤 (从追踪的 span 里读出来, 或者从「查找过程」的 step 事件读出来):
    {"kind": "tool", "tool": "search", "target": "退款状态", "passages": 3, "error": false}
    {"kind": "limit"} ...

一道题的期望 (questions.jsonl):
    {"id": "...", "question": "...", "expected_docs": ["orders.md", "arch.md"], "max_tools": 4}

指标 (每道题):
    tools          调了几次工具
    found_docs     期望的文档里, 证据池里有几份 (召回: 需要的资料找全了没有)
    success        期望的文档全找到了, 并且没撞上限
    efficient      success 并且工具次数不超过 max_tools
失败原因 (只给没成功的, 按先后顺序判断, 取第一个):
    no_tools        一个工具都没调就停了 (该查的没查)
    tool_errors     一半以上的工具调用出错 (参数、id 写错)
    looping         同一个工具、同一个对象重复调了 (换汤不换药地搜)
    hit_limit       撞上了工具次数上限
    missed_docs     查了, 但期望的文档没找全 (搜偏了、停早了)
"""

from collections import Counter
from collections.abc import Sequence
from dataclasses import dataclass
from typing import Any

FAILURES = ("no_tools", "tool_errors", "looping", "hit_limit", "missed_docs")


@dataclass(frozen=True)
class Score:
    tools: int
    found_docs: int
    expected_docs: int
    success: bool
    efficient: bool
    failure: str | None


def score(
    steps: Sequence[dict[str, Any]], evidence_docs: Sequence[str], expected: dict[str, Any]
) -> Score:
    tool_steps = [s for s in steps if s.get("kind") == "tool"]
    want = set(expected.get("expected_docs", []))
    found = len(want & set(evidence_docs))
    limited = any(s.get("kind") == "limit" for s in steps)
    success = found == len(want) and not limited
    efficient = success and len(tool_steps) <= int(expected.get("max_tools", 6))
    return Score(
        tools=len(tool_steps),
        found_docs=found,
        expected_docs=len(want),
        success=success,
        efficient=efficient,
        failure=None if success else _failure(tool_steps, limited, found, len(want)),
    )


def _failure(tool_steps: list[dict[str, Any]], limited: bool, found: int, want: int) -> str:
    if not tool_steps:
        return "no_tools"
    if sum(bool(s.get("error")) for s in tool_steps) * 2 >= len(tool_steps):
        return "tool_errors"
    repeats = Counter((s.get("tool"), str(s.get("target", "")).strip().lower()) for s in tool_steps)
    if any(n > 1 for n in repeats.values()):
        return "looping"
    if limited:
        return "hit_limit"
    return "missed_docs"


def summarize(scores: Sequence[Score]) -> dict[str, Any]:
    """一批题的汇总: 成功率、高效率、平均工具次数、文档召回、失败原因分布."""
    n = len(scores) or 1
    total_docs = sum(s.expected_docs for s in scores) or 1
    return {
        "questions": len(scores),
        "success_rate": round(sum(s.success for s in scores) / n, 3),
        "efficient_rate": round(sum(s.efficient for s in scores) / n, 3),
        "avg_tools": round(sum(s.tools for s in scores) / n, 2),
        "doc_recall": round(sum(s.found_docs for s in scores) / total_docs, 3),
        "failures": {f: sum(s.failure == f for s in scores) for f in FAILURES},
    }
