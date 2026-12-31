"""链路 B 的服务层: 用户提问 → 回答流.

    校验 (归属, 有没有可用的文档) → [多轮: 把追问改写成独立的问题, 旧轮次压缩 (conversation.py)]
      → 检索一次 (documents/services/retrieval.py) → 选 key (llm_access.py)
      → 判断难度 (agent/route.py)
          简单: 直接用这次检索到的段落
          复杂: 智能体自己再查几次 (agent/graph.py), 每查一步发一个 Step 给前端 (「查找过程」)
      → LLM 生成 (提示词在 prompt.py; 输入一字不差地问过就复用那次的回答, answer_cache.py), 回答里用 [n] 标出处 → 先把来源 (Sources) 发给前端, 再逐段转发回答
      → 结束时记用量和历史 (连同来源)

检索放在选 key 之前: 检索失败 (embedding 服务不可用) 时还没扣免费额度.
多轮对话例外: 改写要调模型, 所以先选 key; 后面检索失败时把这次退回去.
两条路都只扣一次免费回答: 用户不需要知道里面调了几次模型, 成本靠智能体的上限控制 (最多 6 次工具调用).
"""

import asyncio
from collections.abc import AsyncGenerator
from dataclasses import dataclass
from datetime import UTC, datetime

import anyio

from app.core import metrics, tracing
from app.core.config import get_settings
from app.core.db import Database
from app.core.errors import (
    KnowledgeBaseEmptyError,
    KnowledgeBaseNotReadyError,
    LLMError,
    LLMUnavailableError,
)
from app.core.logs import LogEvent, log_event
from app.llm import (
    Completion,
    GatewayFactory,
    LLMGateway,
    StreamEvent,
    TextDelta,
    timed,
)
from app.llm.pricing import cost_usd
from app.modules.ask import repository as history_repo
from app.modules.ask.agent import graph as agent
from app.modules.ask.agent import prompts as agent_prompts
from app.modules.ask.agent.graph import Step
from app.modules.ask.agent.route import route
from app.modules.ask.services import answer_cache, conversation
from app.modules.ask.services.prompt import (
    build_system_prompt,
    build_user_message,
    generation_options,
)
from app.modules.ask.services.stream_pace import StreamPace
from app.modules.documents import api as documents
from app.modules.documents.schemas import AnswerSource
from app.modules.knowledge_bases.api import note_used, require_usable
from app.modules.learner_profile import api as learner_profile
from app.modules.memory import api as memory
from app.modules.settings import api as llm_access
from app.modules.tools import api as tools

# 问答: 第一个字最多等多久 (秒). 平时首字 1–3 秒 (含检索)
FIRST_TOKEN_DEADLINE = 30.0


@dataclass(frozen=True)
class Sources:
    """回答流的第一个事件: 这次回答能引用的来源. 前端据此把回答里的 [n] 变成可点的角标.

    query: 多轮对话里追问被改写成的独立问题 (检索用的就是它); 没有改写时为 None.
    前端在回答上方显示「按 … 查找」, 用户看得出系统有没有理解对「它」.
    """

    items: list[AnswerSource]
    query: str | None = None


# 回答流里的事件: 「查找过程」的每一步 (只有智能体那条路有) + 来源 + LLM 的 TextDelta / Completion
AskEvent = Step | Sources | StreamEvent


async def start_answer(
    db: Database,
    platform: LLMGateway | None,
    factory: GatewayFactory,
    owner_id: str,
    kb_id: str,
    question: str,
    conversation_id: str | None = None,
) -> AsyncGenerator[AskEvent]:
    """一次提问 = 一条轨迹 (app/core/tracing.py): 根 span「ask」, 下面挂着改写、检索、智能体的每一轮和工具、写回答.

    回答是流式的: 准备阶段在这里跑完, 剩下的由 HTTP 响应一段一段取. 所以根 span 不能用 with 自动结束,
    而是在流取完 (或者用户停止、出错) 时由 _traced 结束; 每次取下一段时都把它设成「当前的 span」,
    这样流里面开的 span (智能体的一轮、写回答的那次模型调用) 都挂在它下面.
    """
    # 同时在出的回答有上限 (settings/services/answer_slots.py): 最先检查, 超了什么都不做.
    # 名额跟着回答流走: 准备阶段失败就马上还; 否则流结束 (写完 / 用户停止 / 出错) 时由 _traced 还
    slot = await llm_access.take_answer_slot(db, owner_id)
    root = tracing.start_root("ask", **{"kb.id": kb_id, "ask.multi_turn": conversation_id is not None})
    tracing.content(root, "ask.question", question)
    try:
        with tracing.use(root):
            events = await _start_answer(
                db, platform, factory, owner_id, kb_id, question, conversation_id
            )
    except BaseException as e:
        tracing.fail(root, e)
        root.end()
        await slot.release()
        raise
    return _traced(events, root, slot)


async def _traced(
    events: AsyncGenerator[AskEvent], root: object, slot: llm_access.AnswerSlot
) -> AsyncGenerator[AskEvent]:
    """原样转发回答流; 每取一段都挂在根 span 下面, 流结束 (写完 / 停止 / 出错) 时结束根 span, 归还名额."""
    try:
        while True:
            with tracing.use(root):
                try:
                    event = await anext(events)
                except StopAsyncIteration:
                    return
            yield event
    except asyncio.CancelledError:
        # 请求任务被取消时保留为中断，而不是模型 / 服务故障。
        tracing.set_attributes(root, **{"ask.stream.interrupted": True})
        raise
    except GeneratorExit:
        # 响应生成器被主动关闭 (例如客户端断开连接)。
        tracing.set_attributes(root, **{"ask.stream.interrupted": True})
        raise
    except Exception as e:
        tracing.fail(root, e)
        raise
    finally:
        try:
            await events.aclose()
        finally:
            root.end()  # type: ignore[attr-defined]
            await slot.release()


async def _start_answer(
    db: Database,
    platform: LLMGateway | None,
    factory: GatewayFactory,
    owner_id: str,
    kb_id: str,
    question: str,
    conversation_id: str | None = None,
) -> AsyncGenerator[AskEvent]:
    """校验归属, 检索, 启动 LLM 流, 并**等到第一个事件**再返回.

    为什么要先等第一个事件 (peek)?
    HTTP 响应一旦开始发送, 状态码就已经发出去了, 没法再改.
    如果直接把流交给 StreamingResponse, 那么 "key 无效" "模型过载" 这类
    在开头就会出现的错误, 前端看到的会是 200 + 一个错误事件.
    先在这里把第一块拿到手: 开头就失败 → 抛 LLMError → 正常的 502/503;
    拿到了 → 后面再出错才走流里的 error 事件.

    用谁的 key (平台的免费额度 / 用户自己的) 由 settings/services/llm_access.py 决定.
    扣额度放在所有检查之后: 知识库不存在, 还没有文档这类请求, 不该扣用户的次数.
    """
    pace = StreamPace()  # 从收到问题开始计时: 首字时间里包含检索
    # 能提问的: 主人, 和添加了这个公共知识库的人 (require_usable). 额度、提问记录、记忆都按提问的人 (owner_id) 算;
    # 检索按内容的主人 (kb.owner_id: 公共库是平台) 查, 块上存的是它.
    # 两项检查必须按顺序: 并发的话, 别人的空知识库可能先报 "没有文档" (409) 而不是 404,
    # 等于告诉对方 "这个 id 存在"
    kb = await require_usable(db, owner_id, kb_id)
    await _require_ready_documents(db, kb_id)
    content_owner = kb.owner_id
    await note_used(db, owner_id, kb)  # 公共库: 切换抽屉里按最近使用排

    history = await conversation.load(db, owner_id, kb_id, conversation_id)
    # 记忆: 关于这个人的几条 (目标、偏好、薄弱点), 写回答时用来调整讲法
    notes = await memory.for_prompt(db, owner_id, kb_id)
    # 关于你: 身份 + 这个知识库的用途 (系统提示词里的一段, 用来挑例子和深浅)
    learner = learner_profile.prompt_block(await learner_profile.for_prompt(db, owner_id, kb.purpose_for(owner_id)))
    # 用户设置只读一次: "用谁的 key" 和 "回答偏好, 模型参数" 都从这里取
    stored = await llm_access.get_user_settings(db, owner_id)
    if history.empty:
        context = await _retrieve(db, content_owner, kb_id, question)
        lease = await llm_access.acquire(db, platform, factory, owner_id, stored, datetime.now(UTC))
        query = question
    else:
        # 多轮: 先改写追问 (要调模型, 所以先选 key), 旧轮次够了就压缩, 再用改写后的问题检索
        lease = await llm_access.acquire(db, platform, factory, owner_id, stored, datetime.now(UTC))
        usage = llm_access.UsageRecorder.for_lease(db, owner_id, kb_id, lease)
        try:
            query = await conversation.condense(lease.gateway, usage, history, question)
            history = await conversation.compact(lease.gateway, usage, history)
            context = await _retrieve(db, content_owner, kb_id, query)
        except BaseException:
            await llm_access.refund(db, lease)
            raise
    mode = get_settings().ask_agent
    deep = mode == "always" or (
        mode == "auto" and route(query, [src.doc_id for src in context.sources]) == "agent"
    )
    shown = query if query != question else None
    # 轨迹上记下这次怎么走的: 快路还是智能体、追问有没有改写、用了几条记忆
    tracing.annotate(
        **{"ask.route": "agent" if deep else "quick", "ask.rewritten": shown is not None, "ask.memories": len(notes)}
    )
    if deep:
        # 智能体拿到的是改写后的问题: 指代已经换成具体的东西, 它不用再看历史
        events = _researched(
            db, lease, owner_id, kb_id, query, context, stored, history, shown, notes, learner
        )
    else:
        events = _answered(
            lease, question, context, stored, history=history, query=shown, notes=notes, learner=learner
        )
    try:
        # 第一个事件最多等这么久 (故障演练发现: 服务商卡住时, SDK 的超时 + 重试最坏要 3 分钟).
        # 快路的第一个事件是来源, 紧接着第一个字; 智能体那条路是「查找过程」的第一步 (第一次调模型之后).
        # 只限第一个事件: 后面由 SDK 的 "两段数据之间" 超时管
        async with asyncio.timeout(FIRST_TOKEN_DEADLINE):
            first = await anext(events)
    except TimeoutError as e:
        metrics.record_ask_stream_outcome("timeout")
        await events.aclose()
        await llm_access.refund(db, lease)
        raise LLMUnavailableError(f"no answer within {FIRST_TOKEN_DEADLINE:.0f}s") from e
    except StopAsyncIteration:
        metrics.record_ask_stream_outcome("incomplete")
        await llm_access.refund(db, lease)
        return _empty()
    except BaseException:
        # 失败时也要关掉生成器, 让 SDK 释放底层 HTTP 连接;
        # 用户什么都没拿到, 扣掉的免费次数退回去
        await events.aclose()
        await llm_access.refund(db, lease)
        raise
    turn = (
        {
            "conversation_id": conversation_id,
            "search_question": query,
            "summary": history.summary,
            "summary_upto": history.summary_upto,
        }
        if conversation_id
        else None
    )
    return _forward(db, lease, owner_id, kb_id, question, first, events, pace, turn)


async def _retrieve(db: Database, owner_id: str, kb_id: str, query: str) -> documents.Context:
    with tracing.span("retrieve") as span:
        tracing.content(span, "retrieve.query", query)
        context = await documents.retrieve(db, owner_id, kb_id, query)
        tracing.set_attributes(
            span,
            **{
                "retrieve.passages": len(context.sources),
                "retrieve.docs": len({s.doc_id for s in context.sources}),
            },
        )
        return context


async def _answered(
    lease: llm_access.Lease,
    question: str,
    context: documents.Context,
    stored: llm_access.UserSettings,
    note: str = "",
    *,
    history: conversation.History | None = None,
    query: str | None = None,
    notes: list[str] | None = None,
    learner: str = "",
) -> AsyncGenerator[AskEvent]:
    """按这些段落写回答: 先发来源, 再转发模型的流. 快路直接用它; 智能体那条路查完以后也用它 (回答只写一份).

    多轮时带上历史 (conversation.messages): 摘要 + 最近几轮原样 + 这一问.
    """
    message = build_user_message(context, question)
    if note:
        message += f"\n\n{note}"
    chat = conversation.messages(history or conversation.History(turns=[]), message, notes)
    system = build_system_prompt(stored.answer, learner)
    options = generation_options(stored.generation, lease.source)
    # 同样的输入一天之内问过: 直接复用那次的回答 (answer_cache.py, 只对平台的 key)
    ttl = get_settings().answer_cache_seconds
    cache_key = (
        answer_cache.key(lease.provider, lease.model, system, chat, options)
        if ttl and lease.source == "platform"
        else None
    )
    hit = await answer_cache.lookup(cache_key) if cache_key else None
    tracing.annotate(**{"ask.answer_cached": hit is not None})
    if hit is not None:
        source = answer_cache.replay(hit)
    else:
        source = lease.gateway.stream(system=system, messages=chat, options=options)
        if cache_key:
            source = answer_cache.remember(source, cache_key, ttl)
    # timed: 在最后的「账单」上补上这一步的首字和总耗时 (从调模型算起, 不含检索), 一起记进 llm_usage
    events = timed(source, "ask")
    try:
        # 先拿到第一个字再发来源: 模型开头就出错时, 调用方还能返回正常的 502/503 (见 start_answer)
        first = await anext(events)
        yield Sources(context.sources, query)
        yield first
        async for event in events:
            yield event
    finally:
        await events.aclose()


async def _researched(
    db: Database,
    lease: llm_access.Lease,
    owner_id: str,
    kb_id: str,
    question: str,
    context: documents.Context,
    stored: llm_access.UserSettings,
    history: conversation.History | None = None,
    shown: str | None = None,
    notes: list[str] | None = None,
    learner: str = "",
) -> AsyncGenerator[AskEvent]:
    """智能体那条路: 一边查一边发「查找过程」, 查完把证据池编号成来源, 再按它写回答.

    question 是 (改写后的) 独立问题; 写回答时仍带上历史, 回答的语气和指代才接得上.
    """
    ctx = await tools.open_context(db, owner_id, kb_id)
    first = [
        tools.Evidence(src.doc_id, src.filename, src.char_start, src.char_end, text)
        for src, text in zip(context.sources, context.texts, strict=True)
    ]

    # 智能体每一步都记一条用量 (step=agent): 免费次数只扣一次, 但成本要算清楚
    usage = llm_access.UsageRecorder.for_lease(db, owner_id, kb_id, lease)
    found: agent.Found | None = None
    async for item in agent.research(lease.gateway, ctx, question, first, usage):
        if isinstance(item, agent.Found):
            found = item
        else:
            yield item
    assert found is not None
    evidence = documents.Context(
        sources=[
            AnswerSource(
                n=i,
                doc_id=e.doc_id,
                filename=e.filename,
                char_start=e.char_start,
                char_end=e.char_end,
            )
            for i, e in enumerate(found.evidence, start=1)
        ],
        texts=[e.text for e in found.evidence],
    )
    note = agent_prompts.LIMIT_NOTE if found.limited else ""
    async for event in _answered(
        lease, question, evidence, stored, note, history=history, query=shown, notes=notes, learner=learner
    ):
        yield event


async def _require_ready_documents(db: Database, kb_id: str) -> None:
    """至少要有一份处理完成的文档, 才值得花钱调 LLM.

    页面上已经按同样的条件禁用了提问框, 这里是后端的同一道检查: 页面只是体验, 不是防线.
    """
    counts = await documents.count_by_status(db, kb_id)
    if not counts:
        raise KnowledgeBaseEmptyError(f"knowledge base {kb_id} has no documents")
    if counts.get("ready", 0) == 0:
        in_flight = counts.get("pending", 0) + counts.get("processing", 0)
        raise KnowledgeBaseNotReadyError(
            f"knowledge base {kb_id} has no ready documents",
            details={"counts": counts},
            # 还有在处理的, 等一会儿就好; 全部失败了, 等多久都一样
            retryable=in_flight > 0,
        )


async def _empty() -> AsyncGenerator[AskEvent]:
    return
    yield  # 让它成为异步生成器


async def _forward(
    db: Database,
    lease: llm_access.Lease,
    owner_id: str,
    kb_id: str,
    question: str,
    first: AskEvent,
    rest: AsyncGenerator[AskEvent],
    pace: StreamPace,
    turn: dict[str, object] | None = None,
) -> AsyncGenerator[AskEvent]:
    """把已经拿到的第一个事件和后面的流接起来, 原样转发; 一边转发一边攒下来源和回答全文.

    结束时记两笔 (见 ask/repository.py):
      看到 Completion (这次的 "账单")  → 记一条用量, 再记一条 completed 的历史
      用户中途停止 (连接断开)          → 记一条 stopped 的历史, 存已经生成的部分
      流到一半出错 (模型那边的错)      → 什么都不记, 免费次数退回, 错误照常往上抛
    (智能体每一步的用量在 _researched 里已经各记一条.)
    """
    parts: list[str] = []
    sources: list[AnswerSource] = []
    finished = False
    try:
        event = first
        while True:
            if isinstance(event, Sources):
                sources = event.items
            elif isinstance(event, TextDelta):
                parts.append(event.text)
                pace.delta(event.text)
            elif isinstance(event, Completion):
                estimated_cost = cost_usd(
                    event.model,
                    event.input_tokens,
                    event.output_tokens,
                    event.cached_input_tokens,
                )
                metrics.record_answer_generation(
                    input_tokens=event.input_tokens,
                    output_tokens=event.output_tokens,
                    cached_input_tokens=event.cached_input_tokens,
                    duration_ms=event.total_ms,
                    first_token_ms=event.first_token_ms,
                    estimated_cost_usd=estimated_cost,
                )
                tracing.annotate(
                    **{
                        "ask.answer.tokens.input": event.input_tokens,
                        "ask.answer.tokens.output": event.output_tokens,
                        "ask.answer.tokens.cached_input": event.cached_input_tokens,
                        "ask.answer.duration_ms": event.total_ms,
                        "ask.answer.first_token_ms": event.first_token_ms,
                        "ask.answer.estimated_cost_usd": estimated_cost,
                    }
                )
                now = datetime.now(UTC)
                usage_id = await llm_access.record_usage(
                    db,
                    user_id=owner_id,
                    kb_id=kb_id,
                    source=lease.source,
                    provider=lease.provider,
                    completion=event,
                    now=now,
                )
                await history_repo.record(
                    db,
                    owner_id=owner_id,
                    kb_id=kb_id,
                    question=question,
                    answer="".join(parts),
                    status="completed",
                    source=lease.source,
                    model=event.model,
                    usage_id=usage_id,
                    now=now,
                    sources=sources,
                    conversation=turn,
                )
                finished = True
                metrics.record_ask_stream_outcome("completed")
            yield event
            event = await anext(rest)
    except StopAsyncIteration:
        if not finished:
            # 流正常结束但没有 Completion，说明上游未完成交付，不能静默当作成功。
            metrics.record_ask_stream_outcome("incomplete")
        return
    except LLMError:
        # 模型流到一半出错 (故障演练发现的, 2026-11-19): 用户只拿到半句和一条错误, 免费次数退回去,
        # 和 "第一个字之前就失败" 一样. 错误照常往上抛, 路由把它变成 error 事件
        if not finished:
            metrics.record_ask_stream_outcome("failed")
            await llm_access.refund(db, lease)
        raise
    except (asyncio.CancelledError, GeneratorExit):
        # 用户点了停止: 前端断开连接, 这个生成器被取消 (CancelledError) 或被关闭 (GeneratorExit).
        # 两种都不是 Exception 的子类, 所以上面的 "出错" 不会走到这里.
        if not finished:
            metrics.record_ask_stream_outcome("stopped")
        if not finished and parts:
            # shield: 取消还在生效, 不挡住的话, 这次写库的 await 会立刻再被取消一次
            with anyio.CancelScope(shield=True):
                await history_repo.record(
                    db,
                    owner_id=owner_id,
                    kb_id=kb_id,
                    question=question,
                    answer="".join(parts),
                    status="stopped",
                    source=lease.source,
                    # 没有 Completion, 不知道实际回答的模型: 记请求的那个
                    model=lease.model,
                    usage_id=None,
                    now=datetime.now(UTC),
                    sources=sources,
                    conversation=turn,
                )
        raise
    except Exception:
        if not finished:
            metrics.record_ask_stream_outcome("failed")
        raise
    finally:
        # 用户中途断开时, Starlette 会取消这个生成器; 这里把取消传到 SDK 那一层,
        # 关掉和模型服务商的连接 - 模型停止生成, 后面的 token 不再计费.
        await rest.aclose()
        log_event(LogEvent.ASK_PACE, kb=kb_id, model=lease.model, pace=pace.summary())
