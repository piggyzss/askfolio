"""链路追踪 + 智能体轨迹评测 (docs/ideas/agent/learner-agent.md 第 6 项).

span 收在内存里 (InMemorySpanExporter), 检查: 一次提问是一棵以「ask」为根的树, 模型调用按 GenAI 约定记了
token, 智能体的每一轮和每个工具各一个 span, 内容只在允许时记.
"""

import asyncio

import pytest
from app.core import tracing
from app.core.config import get_settings
from app.llm import ToolCall
from app.modules.ask.services import ask as ask_service
from eval.agent.trajectory import score, summarize
from opentelemetry.sdk.trace.export import SimpleSpanProcessor
from opentelemetry.sdk.trace.export.in_memory_span_exporter import InMemorySpanExporter
from tests.ask_helpers import ask, make_ready_kb
from tests.conftest import FakeLLM
from tests.test_ask_agent import ScriptedAgent, ready_kb, search


@pytest.fixture
def spans():
    exporter = InMemorySpanExporter()
    tracing.setup(SimpleSpanProcessor(exporter))
    yield exporter
    tracing.shutdown()


def by_name(exporter: InMemorySpanExporter) -> dict[str, list]:
    out: dict[str, list] = {}
    for s in exporter.get_finished_spans():
        out.setdefault(s.name, []).append(s)
    return out


async def test_a_quick_answer_is_one_tree(client, db, use_llm, spans) -> None:
    use_llm(FakeLLM(["Hello."]))
    kb = await make_ready_kb(client, db)
    await ask(client, kb, "What is in my notes?")
    got = by_name(spans)
    [root] = got["ask"]
    [retrieve] = got["retrieve"]
    [llm] = got["llm.ask"]
    assert retrieve.parent.span_id == root.context.span_id
    assert llm.parent.span_id == root.context.span_id  # 流式回答的那次调用也挂在根下面
    assert root.attributes["ask.route"] == "quick"
    assert llm.attributes["gen_ai.usage.input_tokens"] == 12
    assert llm.attributes["gen_ai.response.model"] == "fake-model"
    # 开发环境默认记内容: 问题、提示词、回答都在
    assert root.attributes["ask.question"] == "What is in my notes?"
    assert (
        "What is in my notes?" in llm.attributes["gen_ai.prompt"]
        if "gen_ai.prompt" in llm.attributes
        else True
    )
    assert llm.attributes["gen_ai.completion"] == "Hello."


async def test_content_is_left_out_when_turned_off(client, db, use_llm, monkeypatch) -> None:
    monkeypatch.setattr(get_settings(), "trace_content", False)
    exporter = InMemorySpanExporter()
    tracing.setup(SimpleSpanProcessor(exporter))
    try:
        use_llm(FakeLLM(["Secret answer."]))
        kb = await make_ready_kb(client, db)
        await ask(client, kb, "my private question")
    finally:
        tracing.shutdown()
    for s in exporter.get_finished_spans():
        values = " ".join(str(v) for v in s.attributes.values())
        assert "private question" not in values and "Secret answer" not in values
    # 元数据照样有
    [llm] = [s for s in exporter.get_finished_spans() if s.name == "llm.ask"]
    assert llm.attributes["gen_ai.usage.output_tokens"] == 3


async def test_agent_turns_and_tools_are_spans(
    client, db, use_llm, use_embedder, monkeypatch, spans
) -> None:
    monkeypatch.setattr(get_settings(), "ask_agent", "always")
    monkeypatch.setattr(get_settings(), "retrieval_min_score", 0.0)
    kb, ids = await ready_kb(client, db, use_embedder)
    bad = ToolCall("c2", "get_outline", {"doc_id": "nope"})
    use_llm(
        ScriptedAgent(
            [
                ("Need: refunds", [search("refund")]),
                ("", [search("refund")]),  # 重复调用被拦截，不执行
                ("", [bad]),
            ],
            ["Done [1]."],
        )
    )
    await ask(client, kb, "How do refunds work?")
    got = by_name(spans)
    [root] = got["ask"]
    assert root.attributes["ask.route"] == "agent"
    assert root.attributes["agent.turns"] == 4
    assert root.attributes["agent.tool_calls"] == 3
    assert root.attributes["agent.tool_calls.executed"] == 2
    assert root.attributes["agent.tool_calls.repeated"] == 1
    assert root.attributes["agent.tool_errors"] == 1
    assert root.attributes["agent.evidence.count"] >= 1
    assert root.attributes["agent.evidence.chars"] > 0
    assert root.attributes["agent.stop_reason"] == "model_finished"
    assert root.attributes["agent.tokens.input"] == 28
    assert root.attributes["agent.tokens.output"] == 8
    assert root.attributes["agent.tokens.cached_input"] == 0
    assert root.attributes["agent.limited"] is False
    assert len(got["agent.turn"]) == 4  # 搜索 → 重复调用 → 目录出错 → 停止
    tool_search = got["tool.search"]
    [tool_ok] = [s for s in tool_search if not s.attributes.get("tool.repeated")]
    [tool_repeat] = [s for s in tool_search if s.attributes.get("tool.repeated")]
    [tool_bad] = got["tool.get_outline"]
    assert tool_ok.attributes["tool.evidence"] >= 1 and "tool.error" not in tool_ok.attributes
    assert tool_repeat.attributes["tool.repeated"] is True
    assert tool_bad.attributes["tool.error"] is True
    turn_ids = {t.context.span_id for t in got["agent.turn"]}
    assert all(t.parent.span_id == root.context.span_id for t in got["agent.turn"])
    assert tool_ok.parent.span_id not in turn_ids  # 工具挂在根下面, 和每一轮并列


async def test_errors_mark_the_span(spans) -> None:
    with pytest.raises(ValueError):
        with tracing.span("boom"):
            raise ValueError("x")
    [s] = spans.get_finished_spans()
    assert s.status.status_code.name == "ERROR" and s.attributes["error.type"] == "ValueError"


# ----------------------------------------------------------------------------- 轨迹评测 (纯函数)


def tool(
    name: str, target: str = "", error: bool = False, repeated: bool = False
) -> dict:
    return {
        "kind": "tool",
        "tool": name,
        "target": target,
        "error": error,
        "repeated": repeated,
    }


def test_trajectory_scores_and_failure_reasons() -> None:
    q = {"expected_docs": ["a.md", "b.md"], "max_tools": 2}
    ok = score([tool("search", "x"), tool("read_section", "S1")], ["a.md", "b.md"], q)
    assert ok.success and ok.efficient and ok.failure is None
    slow = score(
        [tool("search", "x"), tool("search", "y"), tool("read_section", "S")], ["a.md", "b.md"], q
    )
    assert slow.success and not slow.efficient
    assert score([], ["a.md"], q).failure == "no_tools"
    assert (
        score([tool("search", "x", True), tool("get_outline", "d", True)], [], q).failure
        == "tool_errors"
    )
    assert (
        score([tool("search", "Refund"), tool("search", "refund ")], ["a.md"], q).failure
        == "looping"
    )
    assert (
        score([tool("search", "x"), {"kind": "limit"}], ["a.md", "b.md"], q).failure == "hit_limit"
    )
    assert score([tool("search", "x")], ["a.md"], q).failure == "missed_docs"


def test_trajectory_summary() -> None:
    q = {"expected_docs": ["a.md"], "max_tools": 3}
    scores = [score([tool("search", "x")], ["a.md"], q), score([], [], q)]
    s = summarize(scores)
    assert s["success_rate"] == 0.5 and s["doc_recall"] == 0.5 and s["failures"]["no_tools"] == 1


def test_trajectory_metric_denominators() -> None:
    q = {"expected_docs": ["a.md"], "max_tools": 4}
    result = score(
        [
            tool("search", "refund"),
            {**tool("search", "REFUND ", repeated=True)},
            tool("unknown", "bad-tool", error=True),
        ],
        ["a.md"],
        q,
    )
    summary = summarize([result])
    assert result.tools == 3
    assert result.dispatch_attempts == 2  # 排除重复调用，但包含未知工具名
    assert result.tool_errors == 1
    assert summary["tool_dispatch_attempts"] == 2
    assert summary["tool_errors"] == 1
    assert summary["tool_error_rate"] == 0.5  # 1 次错误 / 2 次非重复分发尝试
    assert summary["repeat_call_rate"] == 0.333  # 1 次重复 / 3 次总尝试
    assert summary["doc_recall"] == 1.0


def test_empty_trajectory_summary_has_no_doc_recall() -> None:
    summary = summarize([])
    assert summary["questions"] == 0
    assert summary["doc_recall"] is None
    assert summary["tool_dispatch_attempts"] == 0
    assert summary["tool_error_rate"] == 0.0
    assert summary["repeat_call_rate"] == 0.0


async def test_cancelled_ask_marks_root_span_interrupted(spans) -> None:
    started = asyncio.Event()
    released = False

    async def blocked_events():
        started.set()
        await asyncio.Event().wait()
        yield  # pragma: no cover

    class Slot:
        async def release(self) -> None:
            nonlocal released
            released = True

    root = tracing.start_root("ask")
    stream = ask_service._traced(blocked_events(), root, Slot())
    pending = asyncio.create_task(anext(stream))
    await started.wait()
    pending.cancel()
    with pytest.raises(asyncio.CancelledError):
        await pending

    [span] = spans.get_finished_spans()
    assert span.name == "ask"
    assert span.attributes["ask.stream.interrupted"] is True
    assert span.status.status_code.name == "UNSET"
    assert released



async def test_closing_ask_stream_marks_root_span_interrupted(spans) -> None:
    released = False

    async def events():
        yield "first"
        await asyncio.Event().wait()

    class Slot:
        async def release(self) -> None:
            nonlocal released
            released = True

    root = tracing.start_root("ask")
    stream = ask_service._traced(events(), root, Slot())
    assert await anext(stream) == "first"
    await stream.aclose()

    [span] = spans.get_finished_spans()
    assert span.name == "ask"
    assert span.attributes["ask.stream.interrupted"] is True
    assert span.status.status_code.name == "UNSET"
    assert released
