"""全局模型闸门 (app/llm/gate.py): 同一时刻最多 N 个平台模型请求, 后台任务只能占一部分, 排不上就快速失败."""

import asyncio

import pytest
from app.core import kv
from app.core.config import get_settings
from app.core.errors import LLMUnavailableError
from app.llm import gate
from app.llm.gate import GatedGateway
from app.llm.types import Completion, TextDelta


class SlowLLM:
    """每次流式回答要等 release 事件才结束: 用来让名额一直被占着."""

    def __init__(self) -> None:
        self.release = asyncio.Event()
        self.started = 0

    async def stream(self, *, system, messages, options=None):
        self.started += 1
        yield TextDelta("hi")
        await self.release.wait()
        yield Completion(model="slow", stop_reason="end_turn", input_tokens=1, output_tokens=1)

    async def tool_turn(self, *, system, messages, tools, max_tokens):
        raise NotImplementedError


async def drain(gateway) -> str:
    out = ""
    async for e in gateway.stream(system="s", messages=[]):
        if isinstance(e, TextDelta):
            out += e.text
    return out


@pytest.fixture
def small_gate(client, monkeypatch):
    s = get_settings()
    monkeypatch.setattr(s, "llm_gate_limit", 2)
    monkeypatch.setattr(s, "llm_gate_wait_seconds", 0.3)
    monkeypatch.setattr(s, "llm_gate_background_share", 0.5)
    return s


async def test_third_call_waits_then_fails_fast_when_two_are_running(small_gate):
    slow = SlowLLM()
    gated = GatedGateway(slow)
    running = [asyncio.create_task(drain(gated)) for _ in range(2)]
    while slow.started < 2:
        await asyncio.sleep(0.01)

    with pytest.raises(LLMUnavailableError):
        await drain(gated)  # 门口排了 0.3 秒还是满的: 回「人多, 稍后再试」, 不一直等
    assert slow.started == 2  # 被挡住的那个根本没打到模型

    slow.release.set()
    assert await asyncio.gather(*running) == ["hi", "hi"]
    assert await kv.get().holders(gate.ALL) == 0  # 写完都还回去了


async def test_a_waiting_call_gets_in_when_a_slot_frees_up(small_gate, monkeypatch):
    monkeypatch.setattr(small_gate, "llm_gate_wait_seconds", 5)
    slow = SlowLLM()
    gated = GatedGateway(slow)
    running = [asyncio.create_task(drain(gated)) for _ in range(2)]
    while slow.started < 2:
        await asyncio.sleep(0.01)
    third = asyncio.create_task(drain(gated))
    await asyncio.sleep(0.2)
    assert slow.started == 2  # 还在门口等

    slow.release.set()  # 前两个写完 → 名额空出来 → 第三个进去
    assert await asyncio.gather(*running, third) == ["hi", "hi", "hi"]


async def test_stopping_a_stream_early_gives_the_slot_back(small_gate):
    slow = SlowLLM()
    stream = GatedGateway(slow).stream(system="s", messages=[])
    assert isinstance(await anext(stream), TextDelta)
    assert await kv.get().holders(gate.ALL) == 1

    await stream.aclose()  # 用户点了停止

    assert await kv.get().holders(gate.ALL) == 0


async def test_background_work_leaves_room_for_users(small_gate):
    # 总数 2, 后台最多占一半 = 1 个: 后台任务再多, 用户的请求也总有位置
    with gate.background():
        first = await gate.enter()
        assert await kv.get().holders(gate.BACKGROUND) == 1
        waiting = asyncio.create_task(gate.enter())  # 第二个后台请求: 排队 (后台名额满了)
        await asyncio.sleep(0.2)
        assert not waiting.done()

    user = await gate.enter()  # 用户的请求不受后台名额限制, 直接进
    assert await kv.get().holders(gate.ALL) == 2

    await first.release()  # 后台的第一个做完, 但总数被用户占着一个, 排队的后台请求这时才进得去
    second = await asyncio.wait_for(waiting, 2)
    await second.release()
    await user.release()
    assert await kv.get().holders(gate.ALL) == 0


async def test_gate_opens_when_shared_state_is_down(small_gate, monkeypatch):
    class Broken:
        async def acquire(self, *a):
            raise ConnectionError("redis is down")

        async def release(self, *a):
            raise ConnectionError("redis is down")

    monkeypatch.setattr(kv, "get", lambda: Broken())
    assert await drain(GatedGateway(_Instant())) == "ok"  # 闸门坏了放行, 不能让所有人都问不了


async def test_no_gate_when_limit_is_zero(small_gate, monkeypatch):
    monkeypatch.setattr(small_gate, "llm_gate_limit", 0)
    tickets = [await gate.enter() for _ in range(5)]
    assert await kv.get().holders(gate.ALL) == 0
    for t in tickets:
        await t.release()


class _Instant:
    async def stream(self, *, system, messages, options=None):
        yield TextDelta("ok")
        yield Completion(model="x", stop_reason="end_turn", input_tokens=1, output_tokens=1)


async def test_full_gate_tells_the_client_when_to_retry(small_gate, client):
    held = [await gate.enter(), await gate.enter()]
    with pytest.raises(LLMUnavailableError) as e:
        await gate.enter()
    # 前端据此自动重试一次; HTTP 响应里同时放进 Retry-After 头 (main.py 的 _error_response)
    assert e.value.details["retry_after"] == small_gate.llm_gate_retry_after_seconds
    for t in held:
        await t.release()


async def test_light_model_has_its_own_pool(small_gate, monkeypatch):
    # 主模型的名额满了, 便宜模型 (入库) 照样能进: 两个模型分别限速, 互不挤占
    monkeypatch.setattr(small_gate, "llm_gate_light_limit", 1)
    main = [await gate.enter(), await gate.enter()]
    light = await gate.enter(gate.LIGHT)
    assert await kv.get().holders("llm:light:all") == 1
    with pytest.raises(LLMUnavailableError):
        await gate.enter(gate.LIGHT)  # 便宜模型自己的上限是 1
    for t in [*main, light]:
        await t.release()


async def test_busy_answer_carries_a_retry_after_header(client, db, use_llm):
    from tests.ask_helpers import ask, make_ready_kb
    from tests.conftest import FakeLLM

    kb_id = await make_ready_kb(client, db)
    busy = LLMUnavailableError("gate full", details={"retry_after": 4})
    use_llm(FakeLLM([], fail_at=0, error=busy))
    r = await ask(client, kb_id)
    assert r.status_code == 503
    assert r.headers["retry-after"] == "4"
    assert r.json()["details"]["retry_after"] == 4
