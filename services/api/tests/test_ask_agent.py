"""智能体式检索 (docs/ideas/agent/agentic-rag.md): 复杂问题交给智能体自己查, 查完再写回答.

模型是按剧本走的假模型 (每次 tool_turn 依次给出「说一句话 + 要调哪些工具」);
检索用 FakeEmbedder (按单词计数).
"""

import pytest
from app.core.config import get_settings
from app.core.errors import LLMUnavailableError
from app.llm import (
    DEFAULT_OPTIONS,
    AssistantTurn,
    Completion,
    GenerationOptions,
    TextDelta,
    ToolCall,
    ToolResults,
    ToolTurn,
)
from app.modules.ask.agent import graph
from app.modules.ask.agent.route import route
from app.modules.ask.services import ask as ask_service
from tests.ask_helpers import ask, parse_sse
from tests.conftest import FakeEmbedder, FakeLLM, make_kb, run_worker, upload

ORDERS = b"""# Order states

An order is created, then paid, then shipped. A shipped order can be refunded.

# Refund handling

Refunds go back to the original payment method within three days.
"""
ARCH = b"""# Modules

The billing module handles refunds and payments. The shipping module handles delivery.
"""


class ScriptedAgent(FakeLLM):
    """tool_turn 按剧本依次回答: (说的话, 要调的工具). 剧本用完 = 不再调工具. 记下每次收到的对话."""

    def __init__(self, turns: list[tuple[str, list[ToolCall]]], chunks: list[str]) -> None:
        super().__init__(chunks)
        self.turns = list(turns)
        self.seen: list[list[object]] = []

    async def tool_turn(self, *, system, messages, tools, max_tokens) -> ToolTurn:
        self.seen.append(list(messages))
        text, calls = self.turns.pop(0) if self.turns else ("Found everything.", [])
        return ToolTurn(
            text=text,
            calls=calls,
            turn=AssistantTurn(raw={"turn": len(self.seen)}),
            completion=Completion(
                model="fake-model", stop_reason="end_turn", input_tokens=7, output_tokens=2
            ),
        )


@pytest.fixture
def agent_on(monkeypatch):
    """这个测试里打开智能体 (conftest 默认关着: 测试里没有 embedder 时会被当成复杂问题).
    假的 embedder 只按单词计数, 相似度达不到线上的门槛 (0.60): 门槛放到 0, 检索才找得到东西."""
    monkeypatch.setattr(get_settings(), "ask_agent", "auto")
    monkeypatch.setattr(get_settings(), "retrieval_min_score", 0.0)


async def ready_kb(client, db, use_embedder) -> tuple[str, dict[str, str]]:
    use_embedder(FakeEmbedder())
    kb_id = await make_kb(client)
    ids = {}
    for name, body in (("orders.md", ORDERS), ("arch.md", ARCH)):
        r = await upload(client, kb_id, name, body)
        ids[name] = r.json()["data"]["id"]
        assert await run_worker(db)
    return kb_id, ids


def search(query: str, call_id: str = "c1") -> ToolCall:
    return ToolCall(id=call_id, name="search", arguments={"query": query})


# ----------------------------------------------------------------------------- 判断难度


def test_route_rules() -> None:
    assert route("What does the billing module do?", ["d1"]) == "quick"
    assert route("Compare the order states and the refund steps", ["d1"]) == "agent"
    assert route("订单从下单到退款经过哪些状态?", ["d1"]) == "agent"
    assert route("What is X?", []) == "agent"  # 一段都没找到: 换个说法也许能找到
    assert route("What is X?", ["d1", "d2", "d3"]) == "agent"  # 分散在 3 份文档里


# ----------------------------------------------------------------------------- 整条路


async def test_complex_question_is_researched_then_answered(
    client, db, use_llm, use_embedder, agent_on
) -> None:
    kb_id, ids = await ready_kb(client, db, use_embedder)
    outline = ToolCall("c2", "get_outline", {"doc_id": ids["orders.md"]})
    section = ToolCall(
        "c3", "read_section", {"doc_id": ids["orders.md"], "section_id": f"{ids['orders.md']}:0"}
    )
    first_section = await db["document_sections"].find_one({"doc_id": ids["orders.md"], "seq": 0})
    count = await db["document_sections"].count_documents({"doc_id": ids["orders.md"]})
    fake = use_llm(
        ScriptedAgent(
            [
                (
                    "Need: (1) the order states (2) who handles refunds",
                    [search("refund module", "c1")],
                ),
                ("", [outline]),
                ("", [section]),
                ("Both found.", []),
            ],
            ["Refunds are handled by billing [1]."],
        )
    )

    r = await ask(client, kb_id, "What are the steps of a refund and which module handles it?")
    events = parse_sse(r.text)
    kinds = [name for name, _ in events]
    # 先是「查找过程」, 然后才是来源和回答
    assert kinds[: kinds.index("sources")] == ["step"] * 5
    steps = [data for name, data in events if name == "step"]
    assert steps[0]["kind"] == "plan" and steps[0]["text"].startswith("Need:")
    assert (steps[1]["tool"], steps[1]["target"]) == ("search", "refund module")
    assert (steps[2]["tool"], steps[2]["target"], steps[2]["sections"]) == (
        "get_outline",
        "orders.md",
        count,
    )
    assert (steps[3]["tool"], steps[3]["target"]) == ("read_section", first_section["title"])
    assert not any(s["error"] for s in steps)
    assert steps[4] == {**steps[4], "kind": "check", "text": "Both found."}

    # 来源 = 证据池按编号; 回答那一步看到的就是这些段落
    sources = dict(events)["sources"]["items"]
    assert [s["n"] for s in sources] == list(range(1, len(sources) + 1))
    assert {s["filename"] for s in sources} >= {"orders.md"}
    [(_, messages)] = fake.calls
    assert "Refunds go back to the original payment method" in messages[0].content
    assert "stopped at its limit" not in messages[0].content

    # 工具结果发回给模型时带编号 [E..]; 模型每一轮的回复原样发回
    second = fake.seen[1]
    assert isinstance(second[1], AssistantTurn) and isinstance(second[2], ToolResults)
    # 先检索一次找到的原文已经编号成 [E1]… 放在第一条消息里; 再搜到同样的段落不重复收
    assert "[E1]" in fake.seen[0][0].content
    assert "already found" in second[2].results[0].content

    # 用量: 智能体每一步一条 (step=agent), 回答一条; 免费次数只扣一次 (历史也只有一条)
    usage = [row async for row in db["llm_usage"].find({})]
    assert sorted(row["step"] for row in usage) == ["agent"] * 4 + ["ask"]
    assert await db["ask_history"].count_documents({}) == 1


async def test_simple_question_takes_the_quick_path(
    client, db, use_llm, use_embedder, agent_on, monkeypatch
) -> None:
    kb_id, _ = await ready_kb(client, db, use_embedder)
    fake = use_llm(ScriptedAgent([], ["Billing."]))
    answer_metrics: list[dict[str, object]] = []
    monkeypatch.setattr(
        ask_service.metrics,
        "record_answer_generation",
        lambda **values: answer_metrics.append(values),
    )
    r = await ask(client, kb_id, "What does the billing module handle?")
    events = parse_sse(r.text)
    assert events[0][0] == "sources"
    assert "step" not in [name for name, _ in events]
    assert fake.seen == []  # 智能体没有被调用
    assert len(answer_metrics) == 1
    assert answer_metrics[0]["input_tokens"] == 12
    assert answer_metrics[0]["output_tokens"] == 3
    assert answer_metrics[0]["cached_input_tokens"] == 0
    assert isinstance(answer_metrics[0]["duration_ms"], int)
    assert answer_metrics[0]["estimated_cost_usd"] is None  # 未知模型不虚构价格


async def test_answer_stream_without_completion_is_recorded_as_incomplete(
    client, db, use_llm, use_embedder, agent_on, monkeypatch
) -> None:
    kb_id, _ = await ready_kb(client, db, use_embedder)

    class IncompleteLLM(FakeLLM):
        async def stream(
            self, *, system, messages, options: GenerationOptions = DEFAULT_OPTIONS
        ):
            self.calls.append((system, messages))
            try:
                yield TextDelta("The billing module handles")
            finally:
                self.closed = True

    outcomes: list[str] = []
    monkeypatch.setattr(
        ask_service.metrics,
        "record_ask_stream_outcome",
        outcomes.append,
    )
    fake = use_llm(IncompleteLLM([]))

    response = await ask(client, kb_id, "What does the billing module handle?")

    assert response.status_code == 200
    assert outcomes == ["incomplete"]
    assert await db["ask_history"].count_documents({}) == 0
    assert fake.closed is True


async def test_answer_stream_failure_after_first_token_is_recorded_as_failed(
    client, db, use_llm, use_embedder, agent_on, monkeypatch
) -> None:
    kb_id, _ = await ready_kb(client, db, use_embedder)

    class FailingLLM(FakeLLM):
        async def stream(
            self, *, system, messages, options: GenerationOptions = DEFAULT_OPTIONS
        ):
            self.calls.append((system, messages))
            try:
                yield TextDelta("The billing module handles")
                raise LLMUnavailableError("provider disconnected")
            finally:
                self.closed = True

    outcomes: list[str] = []
    refunds: list[object] = []
    monkeypatch.setattr(
        ask_service.metrics,
        "record_ask_stream_outcome",
        outcomes.append,
    )

    async def record_refund(db, lease):
        refunds.append(lease)

    monkeypatch.setattr(ask_service.llm_access, "refund", record_refund)
    fake = use_llm(FailingLLM([]))

    response = await ask(client, kb_id, "What does the billing module handle?")
    events = parse_sse(response.text)

    assert response.status_code == 200
    assert "error" in [name for name, _ in events]
    assert outcomes == ["failed"]
    # 流已经向用户输出 token, 不退免费额度; 退款只发生在首个事件之前失败.
    assert refunds == []
    assert await db["ask_history"].count_documents({}) == 0
    assert fake.closed is True


async def test_stopping_answer_stream_saves_partial_history(
    client, db, use_embedder, monkeypatch
) -> None:
    from app.modules.ask.services.stream_pace import StreamPace
    from tests.conftest import ALICE

    kb_id, _ = await ready_kb(client, db, use_embedder)
    outcomes: list[str] = []
    monkeypatch.setattr(
        ask_service.metrics,
        "record_ask_stream_outcome",
        outcomes.append,
    )

    lease = ask_service.llm_access.Lease(
        gateway=FakeLLM([]),
        source="platform",
        provider="gemini",
        model="fake-model",
    )
    upstream_closed = False

    async def upstream():
        nonlocal upstream_closed
        try:
            yield TextDelta("The billing module handles refunds")
            yield TextDelta(" and payments.")
        finally:
            upstream_closed = True

    upstream_stream = upstream()
    first_event = await anext(upstream_stream)  # start_answer 已经 peek 过的第一个事件

    stream = ask_service._forward(
        db,
        lease,
        ALICE,
        kb_id,
        "What does the billing module handle?",
        first_event,
        upstream_stream,
        StreamPace(),
    )

    first = await anext(stream)
    assert isinstance(first, TextDelta)
    assert first.text == "The billing module handles refunds"

    await stream.aclose()

    history = await db["ask_history"].find_one(
        {"owner_id": ALICE, "kb_id": kb_id}
    )
    assert history is not None
    assert history["question"] == "What does the billing module handle?"
    assert history["answer"] == "The billing module handles refunds"
    assert history["status"] == "stopped"
    assert history["model"] == "fake-model"
    assert history["usage_id"] is None
    assert outcomes == ["stopped"]
    assert upstream_closed is True


async def test_cancelling_answer_stream_saves_partial_history(
    client, db, use_embedder, monkeypatch
) -> None:
    import asyncio

    from app.modules.ask.services.stream_pace import StreamPace
    from tests.conftest import ALICE

    kb_id, _ = await ready_kb(client, db, use_embedder)
    outcomes: list[str] = []
    monkeypatch.setattr(
        ask_service.metrics,
        "record_ask_stream_outcome",
        outcomes.append,
    )
    lease = ask_service.llm_access.Lease(
        gateway=FakeLLM([]),
        source="platform",
        provider="gemini",
        model="fake-model",
    )
    waiting = asyncio.Event()
    upstream_closed = False

    async def upstream():
        nonlocal upstream_closed
        try:
            yield TextDelta("The billing module handles refunds")
            await waiting.wait()
        finally:
            upstream_closed = True

    upstream_stream = upstream()
    first_event = await anext(upstream_stream)
    stream = ask_service._forward(
        db,
        lease,
        ALICE,
        kb_id,
        "What does the billing module handle?",
        first_event,
        upstream_stream,
        StreamPace(),
    )

    first = await anext(stream)
    assert isinstance(first, TextDelta)
    assert first.text == "The billing module handles refunds"

    pending = asyncio.create_task(anext(stream))
    await asyncio.sleep(0)
    pending.cancel()
    try:
        await pending
    except asyncio.CancelledError:
        pass
    else:
        raise AssertionError("answer stream task should propagate cancellation")

    history = await db["ask_history"].find_one(
        {"owner_id": ALICE, "kb_id": kb_id}
    )
    assert history is not None
    assert history["answer"] == "The billing module handles refunds"
    assert history["status"] == "stopped"
    assert history["usage_id"] is None
    assert outcomes == ["stopped"]
    assert upstream_closed is True


async def test_stopping_after_completion_keeps_completed_outcome(
    client, db, use_embedder, monkeypatch
) -> None:
    from app.modules.ask.services.stream_pace import StreamPace
    from tests.conftest import ALICE

    kb_id, _ = await ready_kb(client, db, use_embedder)
    outcomes: list[str] = []
    monkeypatch.setattr(
        ask_service.metrics,
        "record_ask_stream_outcome",
        outcomes.append,
    )

    async def record_usage(*args, **kwargs):
        return "usage-id"

    monkeypatch.setattr(ask_service.llm_access, "record_usage", record_usage)
    lease = ask_service.llm_access.Lease(
        gateway=FakeLLM([]),
        source="platform",
        provider="gemini",
        model="fake-model",
    )

    async def upstream():
        yield Completion(
            model="fake-model",
            stop_reason="end_turn",
            input_tokens=12,
            output_tokens=4,
            total_ms=120,
            first_token_ms=30,
        )

    stream = ask_service._forward(
        db,
        lease,
        ALICE,
        kb_id,
        "What does the billing module handle?",
        TextDelta("The billing module handles refunds."),
        upstream(),
        StreamPace(),
    )

    first = await anext(stream)
    assert isinstance(first, TextDelta)
    completion = await anext(stream)
    assert isinstance(completion, Completion)

    # 客户端在收到 Completion 后才关闭连接；完成状态已经持久化，不应再记 stopped。
    await stream.aclose()

    history = await db["ask_history"].find_one(
        {"owner_id": ALICE, "kb_id": kb_id}
    )
    assert history is not None
    assert history["answer"] == "The billing module handles refunds."
    assert history["status"] == "completed"
    assert history["usage_id"] == "usage-id"
    assert outcomes == ["completed"]


async def test_the_search_stops_at_the_limit_and_says_so(
    client, db, use_llm, use_embedder, agent_on
) -> None:
    kb_id, _ = await ready_kb(client, db, use_embedder)
    # 每一轮都要再搜 (换着说法): 到 6 次就停
    turns = [
        ("Need: everything" if i == 0 else "", [search(f"try {i}", f"c{i}")]) for i in range(10)
    ]
    fake = use_llm(ScriptedAgent(turns, ["Partly."]))
    r = await ask(client, kb_id, "List all the order states")
    steps = [data for name, data in parse_sse(r.text) if name == "step"]
    assert [s["kind"] for s in steps].count("tool") == graph.MAX_TOOL_CALLS
    assert steps[-1]["kind"] == "limit"
    [(_, messages)] = fake.calls
    assert "stopped at its limit" in messages[0].content  # 回答里要说明哪部分没找到


async def test_a_bad_tool_call_is_reported_back_to_the_model(
    client, db, use_llm, use_embedder, agent_on
) -> None:
    kb_id, _ = await ready_kb(client, db, use_embedder)
    bad = ToolCall("c1", "get_outline", {"doc_id": "not-a-document"})
    fake = use_llm(ScriptedAgent([("Need: outline", [bad])], ["Ok."]))
    r = await ask(client, kb_id, "Summarize the documents")
    steps = [data for name, data in parse_sse(r.text) if name == "step"]
    assert steps[1]["error"] is True
    # doc_id 格式通过 Schema，但知识库里不存在：结构有效和业务语义错误分开记录
    assert steps[1]["arguments_valid"] is True
    result = fake.seen[1][-1]
    assert isinstance(result, ToolResults) and result.results[0].is_error
    assert "list_documents" in result.results[0].content  # 告诉模型怎么改


async def test_model_failure_midway_still_answers_with_what_was_found(
    client, db, use_llm, use_embedder, agent_on
) -> None:
    kb_id, _ = await ready_kb(client, db, use_embedder)

    class FailsSecondTime(ScriptedAgent):
        async def tool_turn(self, **kwargs) -> ToolTurn:
            if len(self.seen) == 1:
                self.seen.append([])
                raise LLMUnavailableError("busy")
            return await super().tool_turn(**kwargs)

    fake = use_llm(
        FailsSecondTime(
            [("Need: states", [search("order states")])], ["Created, paid, shipped [1]."]
        )
    )
    r = await ask(client, kb_id, "List the order states")
    kinds = [name for name, _ in parse_sse(r.text)]
    assert "done" in kinds and "error" not in kinds
    assert fake.calls  # 回答照样写了


async def test_repeating_the_same_call_is_not_run_again(
    client, db, use_llm, use_embedder, agent_on
) -> None:
    kb_id, _ = await ready_kb(client, db, use_embedder)
    # 第二次是同一个搜索词 (只差大小写和空格): 原地打转
    turns = [
        ("Need: order states", [search("order states", "c1")]),
        ("", [search(" Order  STATES ", "c2")]),
    ]
    fake = use_llm(ScriptedAgent(turns, ["Done."]))
    r = await ask(client, kb_id, "List all the order states and refund steps")

    steps = [data for name, data in parse_sse(r.text) if name == "step"]
    tool_steps = [step for step in steps if step["kind"] == "tool"]
    assert len(tool_steps) == 2  # 执行调用 + 被拦截的重复调用
    assert sum(not step["repeated"] for step in tool_steps) == 1
    assert sum(step["repeated"] for step in tool_steps) == 1
    result = fake.seen[2][-1]
    assert isinstance(result, ToolResults)
    assert result.results[0].content == graph.REPEATED_CALL_NOTE  # 告诉模型: 换个说法, 或者直接回答


async def test_several_calls_in_one_turn_run_at_the_same_time_but_keep_their_order(
    client, db, use_llm, use_embedder, agent_on, monkeypatch
) -> None:
    import asyncio
    from dataclasses import replace

    from app.modules.tools import api as tools

    kb_id, _ = await ready_kb(client, db, use_embedder)
    running = 0
    peak = 0
    spec = tools.REGISTRY["search"]

    async def slow_search(ctx, args):
        # 记下同时有几个搜索在跑: 串行时永远是 1
        nonlocal running, peak
        running += 1
        peak = max(peak, running)
        await asyncio.sleep(0.05)
        running -= 1
        return await spec.run(ctx, args)

    monkeypatch.setitem(tools.REGISTRY, "search", replace(spec, run=slow_search))
    bad = ToolCall("c2", "read_section", {"doc_id": "nope", "section_id": "nope:0"})
    turns = [("Need: states and refunds", [search("order states", "c1"), bad, search("refund", "c3")])]
    fake = use_llm(ScriptedAgent(turns, ["Done."]))
    r = await ask(client, kb_id, "List all the order states and refund steps")

    assert peak == 2  # 两个搜索同时跑
    # 「查找过程」和发回给模型的结果都按模型要的顺序, 不按谁先跑完; 出错的那个不影响另外两个
    steps = [data for name, data in parse_sse(r.text) if name == "step" and data["kind"] == "tool"]
    assert [(s["tool"], s["error"]) for s in steps] == [
        ("search", False),
        ("read_section", True),
        ("search", False),
    ]
    result = fake.seen[1][-1]
    assert isinstance(result, ToolResults)
    assert [x.call_id for x in result.results] == ["c1", "c2", "c3"]
    assert [x.is_error for x in result.results] == [False, True, False]



async def test_invalid_tool_argument_schema_is_marked_separately(
    client, db, use_llm, use_embedder, agent_on
) -> None:
    kb_id, _ = await ready_kb(client, db, use_embedder)
    bad = ToolCall("c1", "search", {"query": ""})
    fake = use_llm(ScriptedAgent([("Need: search", [bad])], ["I cannot search with an empty query."]))
    r = await ask(client, kb_id, "Compare order states and refund steps")
    steps = [data for name, data in parse_sse(r.text) if name == "step"]
    tool_step = next(step for step in steps if step.get("tool") == "search")

    assert tool_step["error"] is True
    assert tool_step["arguments_valid"] is False
    result = fake.seen[1][-1]
    assert isinstance(result, ToolResults) and result.results[0].is_error
