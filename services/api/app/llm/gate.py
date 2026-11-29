"""全局模型闸门: 同一时刻最多 N 个平台模型请求 (所有实例加起来).

为什么要: 模型服务商按「每分钟请求数 / token 数」限速. 没有闸门时, 100 个人同时提问就是 100 个请求
同时打过去: 一起撞上限速, 一起等到超时, 谁都拿不到回答. 有闸门时, 前 N 个照常进行,
后面的在门口排几秒; 排太久就直接回「现在人多, 稍后再试」(快速失败), 而不是让所有人都慢慢超时.
这叫「背压」(backpressure): 下游扛不住时, 把压力挡在入口, 而不是让它在内部堆积.

    request ──▶ [ gate: N slots, shared by all instances ] ──▶ model provider
                      │ full: wait up to llm_gate_wait_seconds, then 503 "busy"

两种优先级 (同一个总数里分):
  前台    用户在等的: 提问、开一轮练习、批改. 只占总名额
  后台    没人在等的: 文档索引 (分节、建议问题)、每日 Agent、图谱. 先占「后台名额」(总数的一部分),
          再占总名额. 这样后台任务再多, 也总给前台留着位置. 后台等得久 (几分钟), 反正没人在等
用 with background(): 标出后台 (documents/jobs/worker.py 和 agenda 里).

按模型分池: 主模型 (llm_model) 和便宜一档的模型 (llm_light_model) 各一个闸门 (llm:all / llm:light:all).
服务商按模型分别限速; 共用一个池的话, 入库高峰 (便宜模型、后台) 会把用户提问 (主模型) 挤在门外.

排不上时的 503 带 retry_after (秒, 响应头 Retry-After 也有): 网页和手机收到后自动重试一次 (core 的 autoRetryDelay).

只管平台的 key (get_llm): 用户自己的 key 花的是他自己的限速和钱, 不占我们的名额.

名额存在共享状态里 (app/core/kv 的信号量, 默认 MongoDB, 配了就 Redis), 带到期时间:
进程崩了没还的名额到期自动作废. 共享状态出错时放行 (记 L0003): 闸门坏了不该让所有人都问不了.
"""

import asyncio
import random
import secrets
import time
from collections.abc import AsyncGenerator, Iterator, Sequence
from contextlib import contextmanager
from contextvars import ContextVar

import anyio

from app.core import kv
from app.core.config import get_settings
from app.core.errors import LLMUnavailableError
from app.core.logs import LogEvent, log_event
from app.llm.chat import LLMGateway
from app.llm.types import (
    DEFAULT_OPTIONS,
    AgentMessage,
    ChatMessage,
    GenerationOptions,
    StreamEvent,
    ToolSchema,
    ToolTurn,
)

ALL = "llm:all"
BACKGROUND = "llm:background"
MAIN = "main"
LIGHT = "light"
BACKGROUND_WAIT_SECONDS = 600.0  # 后台任务没人在等, 排久一点也没关系; 再久就交给任务队列的重试

# ContextVar: 跟着「当前这个异步任务」走的变量. 在 with background() 里发起的模型调用, 不管隔了几层函数,
# 读到的都是 True; 别的请求 (别的异步任务) 读到的还是 False, 互不影响
_background: ContextVar[bool] = ContextVar("llm_background", default=False)


@contextmanager
def background() -> Iterator[None]:
    token = _background.set(True)
    try:
        yield
    finally:
        _background.reset(token)


class _Ticket:
    """占到的名额. release() 可以调多次, 只还一次."""

    def __init__(self, names: list[str], holder: str) -> None:
        self.names = names
        self.holder = holder
        self._done = False

    async def release(self) -> None:
        if self._done or not self.names:
            return
        self._done = True
        # shield: 用户断开时整个请求正在被取消, 不挡住的话这次归还也会被取消, 名额只能等到期
        with anyio.CancelScope(shield=True):
            store = kv.get()
            for name in self.names:
                try:
                    await store.release(name, self.holder)
                except Exception as e:
                    log_event(LogEvent.KV_UNAVAILABLE, op="gate.release", error=repr(e))


async def _try(names_limits: list[tuple[str, int]], holder: str, ttl: float) -> list[str] | None:
    """按顺序占几个名额, 全占到返回占到的名单; 中途有一个满了, 把已经占的还回去, 返回 None."""
    store = kv.get()
    got: list[str] = []
    for name, limit in names_limits:
        if not await store.acquire(name, holder, limit, ttl):
            for n in got:
                await store.release(n, holder)
            return None
        got.append(name)
    return got


def _names(pool: str) -> tuple[str, str]:
    """一个池的两个信号量名 (总名额, 后台名额). 主模型沿用最早的名字."""
    if pool == MAIN:
        return ALL, BACKGROUND
    return f"llm:{pool}:all", f"llm:{pool}:background"


def _limit(pool: str) -> int:
    s = get_settings()
    if pool == LIGHT and s.llm_gate_light_limit is not None:
        return s.llm_gate_light_limit if s.llm_gate_limit else 0
    return s.llm_gate_limit


async def enter(pool: str = MAIN) -> _Ticket:
    """在门口排队拿一个名额. 闸门关着 (llm_gate_limit 没设) 时直接放行."""
    s = get_settings()
    limit = _limit(pool)
    holder = secrets.token_hex(8)
    if not limit:
        return _Ticket([], holder)
    bg = _background.get()
    all_name, bg_name = _names(pool)
    wanted = [(all_name, limit)]
    if bg:
        wanted.insert(0, (bg_name, max(1, int(limit * s.llm_gate_background_share))))
    wait = BACKGROUND_WAIT_SECONDS if bg else s.llm_gate_wait_seconds
    deadline = time.monotonic() + wait
    delay = 0.1
    while True:
        try:
            got = await _try(wanted, holder, s.llm_gate_slot_seconds)
        except Exception as e:
            log_event(LogEvent.KV_UNAVAILABLE, op="gate.acquire", error=repr(e))
            return _Ticket([], holder)  # 共享状态坏了: 放行
        if got is not None:
            return _Ticket(got, holder)
        if time.monotonic() >= deadline:
            log_event(
                LogEvent.LLM_GATE_FULL, pool=pool, limit=limit, background=bg, waited_seconds=wait
            )
            raise LLMUnavailableError(
                "too many requests to the model right now; try again shortly",
                details={"retry_after": s.llm_gate_retry_after_seconds},
            )
        # 退避 + 随机抖动: 一批同时被挡住的请求不会每次都同时再来抢
        await asyncio.sleep(delay * (0.5 + random.random()))
        delay = min(delay * 2, 1.0)


class GatedGateway:
    """包住一个网关: 每次调用前在闸门排队, 结束 (写完 / 出错 / 用户断开) 时归还.

    流式回答要等到整个流结束才还 (名额跟着流走), 所以 stream 也是一个生成器, 在 finally 里还.
    """

    def __init__(self, inner: LLMGateway, pool: str = MAIN) -> None:
        self.inner = inner
        self.pool = pool

    async def stream(
        self,
        *,
        system: str,
        messages: Sequence[ChatMessage],
        options: GenerationOptions = DEFAULT_OPTIONS,
    ) -> AsyncGenerator[StreamEvent]:
        ticket = await enter(self.pool)
        try:
            source = self.inner.stream(system=system, messages=messages, options=options)
            try:
                async for event in source:
                    yield event
            finally:
                await source.aclose()  # 提前结束时把关闭传给 SDK, 断开和服务商的连接
        finally:
            await ticket.release()

    async def tool_turn(
        self,
        *,
        system: str,
        messages: Sequence[AgentMessage],
        tools: Sequence[ToolSchema],
        max_tokens: int,
    ) -> ToolTurn:
        ticket = await enter(self.pool)
        try:
            return await self.inner.tool_turn(
                system=system, messages=messages, tools=tools, max_tokens=max_tokens
            )
        finally:
            await ticket.release()
