"""智能体式检索的 ReAct 循环: 模型自己决定查什么、查几次, 查够了停 (docs/ideas/agent/agentic-rag.md 第二节).

    START → agent ─┬─ 要调工具 → tools ─┬─ 没到上限 → agent
                   │                    └─ 到上限 → END (带着已有的原文去回答)
                   └─ 不调了 (它觉得够了) → END

  agent  调一次模型 (带工具, gateway.tool_turn): 第一轮先写一句计划, 停之前自查一遍
  tools  执行模型要的工具 (modules/tools; 同一轮要了几个就同时跑), 找到的原文放进证据池, 结果发回给模型

证据池: 找到的每段原文按顺序编号 E1, E2…; 同一段 (同一文档、区间重叠) 只收一次; 总字数有上限,
满了就不再收 (告诉模型). 智能体只找证据, 不写回答: 图跑完, 问答的 service 把证据池编号成 [n] 写回答.

和学习链路的图不一样: 这里一次请求里跑完, 中间不停下来等人, 所以不需要存档器, 图在内存里跑.
「查找过程」的每一步用 LangGraph 的 get_stream_writer() 往外推 (stream_mode="custom"),
service 收到一步就发一个 step 事件给前端.
"""

import asyncio
import json
import operator
import time
from collections.abc import AsyncGenerator, Awaitable, Callable
from dataclasses import dataclass, replace
from functools import partial
from typing import Annotated, Any, Literal, TypedDict

from langgraph.config import get_stream_writer
from langgraph.graph import END, START, StateGraph
from pydantic import ValidationError

from app.core import metrics, tracing
from app.core.errors import LLMError
from app.llm import (
    AgentMessage,
    ChatMessage,
    Completion,
    LLMGateway,
    ToolCall,
    ToolResult,
    ToolResults,
    ToolSchema,
)
from app.modules.ask.agent import prompts
from app.modules.tools import api as tools

MAX_TOOL_CALLS = 6  # 一次问答最多调几次工具 (每次都是一个来回, 也都花钱)
EVIDENCE_MAX_CHARS = 24_000  # 证据池最多多少字 (约 8000 token): 回答那一步的输入也就这么大
AGENT_TOKENS = 8000  # 每一步模型输出的上限: 计划 + 工具参数很短, 但开着思考的模型思考也算在里面
PASSAGE_PREVIEW = 1500  # 发回给模型的每段原文最多多少字 (证据池里存全文, 回答时用全文)

UsageHook = Callable[[Completion], Awaitable[None]]


@dataclass(frozen=True)
class Step:
    """「查找过程」里的一行 (发给前端的 step 事件). 前端按 kind / tool 选文案, 不显示模型的原话以外的英文.

    kind   plan 计划 / tool 调了一个工具 / check 停之前的自查 / limit 到了上限
    tool   哪个工具 (kind=tool 时)
    target 工具的对象: 搜索的词 / 文档名 / 章节名
    passages, docs, sections  工具的结果: 找到几段、来自几份文档 / 目录有几节
    text   计划、自查的那一句 (模型写的, 和问题同一种语言)
    error  工具调用出错 (参数不对、文档不在这个知识库): 模型会换个调用
    repeated  是否为重复调用 (已拦截, 没有真正执行)
    """

    kind: Literal["plan", "tool", "check", "limit"]
    tool: str | None = None
    target: str = ""
    passages: int | None = None
    docs: int | None = None
    sections: int | None = None
    text: str = ""
    error: bool = False
    repeated: bool = False
    arguments_valid: bool | None = None


@dataclass(frozen=True)
class Found:
    """图跑完: 证据池 (按编号顺序) + 是不是查到上限才停的 (回答里要说明哪部分没找到)."""

    evidence: list[tools.Evidence]
    limited: bool
    stop_reason: Literal["model_finished", "tool_limit", "model_error"]


class AgentState(TypedDict):
    messages: Annotated[list[AgentMessage], operator.add]
    evidence: Annotated[list[tools.Evidence], operator.add]
    pending: list[ToolCall]  # 模型这一轮要调的工具 (tools 节点执行它们)
    calls: int  # 已经调了几次工具
    turns: int  # Agent 模型决策轮数
    executed_tool_calls: int  # 实际进入工具函数的调用数
    repeated_calls: int  # 被去重拦截的重复调用数
    tool_errors: int  # 未知工具或工具执行错误数
    # 调过的工具调用 (工具名 + 参数, 见 _signature): 原样再调一次时不再执行 (原地打转)
    seen: Annotated[list[str], operator.add]
    planned: bool  # 计划那一句发过没有 (之后模型说的话算自查)
    limited: bool
    stop_reason: str


def _schemas() -> list[ToolSchema]:
    return [ToolSchema(t.name, t.description, t.parameters()) for t in tools.REGISTRY.values()]


def format_evidence(evidence: list[tools.Evidence], start: int) -> str:
    """发给模型看的原文: 每段 [E编号] 文件名 › 位置, 下面是原文 (太长只给开头)."""
    lines = []
    for i, e in enumerate(evidence, start=start):
        where = f" › {e.where}" if e.where else ""
        text = e.text if len(e.text) <= PASSAGE_PREVIEW else e.text[:PASSAGE_PREVIEW] + " …"
        lines.append(f"[E{i}] {e.filename}{where}\n{text}")
    return "\n\n".join(lines) if lines else "(nothing)"


def _overlaps(a: tools.Evidence, b: tools.Evidence) -> bool:
    return a.doc_id == b.doc_id and a.char_start < b.char_end and b.char_start < a.char_end


def _admit(
    pool: list[tools.Evidence], new: list[tools.Evidence]
) -> tuple[list[tools.Evidence], bool]:
    """新找到的原文里, 哪些能进证据池: 和已有的重叠就不要; 总字数到上限就不再收. 返回 (收下的, 满没满)."""
    used = sum(len(e.text) for e in pool)
    taken: list[tools.Evidence] = []
    full = False
    for e in new:
        if any(_overlaps(e, old) for old in [*pool, *taken]):
            continue
        if used + len(e.text) > EVIDENCE_MAX_CHARS:
            full = True
            continue
        taken.append(e)
        used += len(e.text)
    return taken, full


async def agent(
    state: AgentState, *, gateway: LLMGateway, on_usage: UsageHook
) -> dict[str, object]:
    write = get_stream_writer()
    started = time.perf_counter()
    turns = state["turns"] + 1
    try:
        # 轨迹: 智能体的一轮 = 一个 span, 记下用了多少 token、要调哪几个工具 (app/core/tracing.py)
        with tracing.span("agent.turn", **{"askfolio.step": "agent", "agent.calls_so_far": state["calls"]}) as span:
            turn = await gateway.tool_turn(
                system=prompts.system(MAX_TOOL_CALLS),
                messages=state["messages"],
                tools=_schemas(),
                max_tokens=AGENT_TOKENS,
            )
            tracing.set_attributes(
                span,
                **{
                    "gen_ai.response.model": turn.completion.model,
                    "gen_ai.usage.input_tokens": turn.completion.input_tokens,
                    "gen_ai.usage.output_tokens": turn.completion.output_tokens,
                    "agent.requested_tools": ",".join(c.name for c in turn.calls),
                },
            )
            tracing.content(span, "gen_ai.completion", turn.text)
    except LLMError:
        # 查到一半模型出错: 已经找到原文的, 带着它去回答 (总比整个问答失败好); 一段都没有才报错
        if state["evidence"] and state["calls"] > 0:
            return {"pending": [], "stop_reason": "model_error", "turns": turns}
        raise
    ms = round((time.perf_counter() - started) * 1000)
    # 不流式: 首字和写完是同一刻. 记成「智能体」这一步, 成本统计里和回答分开
    await on_usage(replace(turn.completion, step="agent", first_token_ms=ms, total_ms=ms))
    text = " ".join(turn.text.split())
    if text:
        kind: Literal["plan", "check"] = "plan" if not state["planned"] else "check"
        if kind == "plan" or not turn.calls:  # 中间顺口说的话不显示, 只显示计划和最后的自查
            write(Step(kind=kind, text=text[:300]))
    return {
        "messages": [turn.turn],
        "turns": turns,
        "pending": turn.calls,
        "planned": state["planned"] or bool(text),
        "stop_reason": "model_finished" if not turn.calls else "",
    }


async def run_tools(state: AgentState, *, ctx: tools.ToolContext) -> dict[str, object]:
    """执行模型这一轮要的工具. 分三步:

      1. 按顺序过一遍: 超上限的、和之前一模一样的 (原地打转)、不认识的工具, 直接给结果, 不执行
      2. 剩下的**同时**执行 (asyncio.gather): 模型一次要搜三个词时, 三次检索一起跑, 等最慢的那个就行,
         不用一个接一个地等. 工具都是只读的 (搜索、看目录、读一节), 同时跑不会互相影响
      3. 再按模型要的顺序收结果: 证据编号 (E1, E2…)、「查找过程」的顺序都和串行时一样, 不随谁先跑完而变
    """
    write = get_stream_writer()
    pool = list(state["evidence"])
    calls = state["calls"]
    seen = set(state["seen"])
    new_seen: list[str] = []
    repeated_calls = state["repeated_calls"]
    tool_errors = state["tool_errors"]
    # 每个调用的结果先占一个位置 (按模型给的顺序): 不执行的现在就填好, 要执行的等第 2 步
    results: list[ToolResult | None] = []
    runnable: list[tuple[int, ToolCall, tools.ToolSpec]] = []
    for call in state["pending"]:
        if calls >= MAX_TOOL_CALLS:
            # 同一轮里要得太多: 超出的不执行, 也要回一个结果 (每个工具调用都要有对应的结果)
            results.append(ToolResult(call.id, "Tool call limit reached; not run.", is_error=True))
            continue
        calls += 1
        signature = _signature(call)
        if signature in seen:
            repeated_calls += 1
            # 原地打转: 和之前某一次 (或者这一轮前面的某一个) 一模一样, 结果也会一模一样. 不执行
            # (省一次检索; 事件带 repeated 标记供评测, 前端不展示), 但照样算一次: 一直重复的话, 很快就到上限, 不会无限转下去
            with tracing.span(f"tool.{call.name}", **{"tool.name": call.name, "tool.repeated": True}):
                results.append(ToolResult(call.id, REPEATED_CALL_NOTE))
            spec = tools.REGISTRY.get(call.name)
            arguments_valid = _arguments_valid(call, spec) if spec else None
            write(Step(kind="tool", tool=call.name, target=_target(call), repeated=True, arguments_valid=arguments_valid))
            continue
        seen.add(signature)
        new_seen.append(signature)
        spec = tools.REGISTRY.get(call.name)
        if spec is None:
            tool_errors += 1
            results.append(ToolResult(call.id, f"Unknown tool {call.name!r}.", is_error=True))
            write(Step(kind="tool", tool=call.name, target=_target(call), error=True))
            continue
        runnable.append((len(results), call, spec))
        results.append(None)

    executed_tool_calls = state["executed_tool_calls"] + len(runnable)
    outcomes = await asyncio.gather(*(_call(ctx, call, spec) for _, call, spec in runnable))

    taken_all: list[tools.Evidence] = []
    for (slot, call, spec), out in zip(runnable, outcomes, strict=True):
        target = _target(call)
        if isinstance(out, tools.ToolError):
            tool_errors += 1
            results[slot] = ToolResult(call.id, str(out), is_error=True)
            write(Step(kind="tool", tool=call.name, target=target, error=True, arguments_valid=_arguments_valid(call, spec)))
            continue
        taken, full = _admit([*pool, *taken_all], out.evidence)
        start = len(pool) + len(taken_all) + 1
        taken_all += taken
        body = out.text
        if taken:
            body += "\n\n" + format_evidence(taken, start)
        elif out.evidence:
            body += "\n(All of these passages were already found.)"
        if full:
            body += "\n(The evidence pool is full; stop searching and finish.)"
        results[slot] = ToolResult(call.id, body)
        write(replace(_tool_step(call, target, out, taken), arguments_valid=_arguments_valid(call, spec)))
    limited = calls >= MAX_TOOL_CALLS
    if limited:
        write(Step(kind="limit"))
    return {
        "messages": [ToolResults(tuple(r for r in results if r is not None))],
        "evidence": taken_all,
        "calls": calls,
        "executed_tool_calls": executed_tool_calls,
        "repeated_calls": repeated_calls,
        "tool_errors": tool_errors,
        "seen": new_seen,
        "pending": [],
        "limited": limited,
        "stop_reason": "tool_limit" if limited else "",
    }


async def _call(
    ctx: tools.ToolContext, call: ToolCall, spec: tools.ToolSpec
) -> tools.ToolOutput | tools.ToolError:
    """执行一个工具. 参数不对、文档不在这个知识库 (ToolError) 不往外抛, 当作结果返回:
    同时跑的几个里有一个出错, 其他的照常收下, 模型看到错误会换个调用.
    轨迹: 每次工具调用一个 span: 哪个工具、对象 (搜索词 / 章节)、结果摘要、出没出错."""
    with tracing.span(f"tool.{call.name}", **{"tool.name": call.name}) as span:
        tracing.content(span, "tool.target", _target(call))
        try:
            out = await spec.call(ctx, call.arguments)
        except tools.ToolError as e:
            tracing.set_attributes(span, **{"tool.error": True})
            tracing.content(span, "tool.error_message", str(e))
            return e
        tracing.set_attributes(span, **{"tool.summary": out.summary, "tool.evidence": len(out.evidence)})
        return out


REPEATED_CALL_NOTE = (
    "You already made this exact call; its results are above and would be the same. "
    "Try a different query or tool, or stop and answer with what you have."
)


def _arguments_valid(call: ToolCall, spec: tools.ToolSpec) -> bool:
    """只检查工具参数的结构化 Schema，不代表引用的资源存在或业务语义正确。"""
    try:
        spec.args.model_validate(call.arguments)
    except ValidationError:
        return False
    return True


def _signature(call: ToolCall) -> str:
    """一次工具调用的「指纹」: 工具名 + 参数. 文字参数去掉首尾空白、不分大小写 ("Pricing " 和 "pricing" 算同一个)."""
    args = {
        k: (" ".join(v.split()).lower() if isinstance(v, str) else v)
        for k, v in sorted(call.arguments.items())
    }
    return call.name + json.dumps(args, ensure_ascii=False, sort_keys=True, default=str)


def _target(call: ToolCall) -> str:
    args = call.arguments
    return str(
        args.get("query") or args.get("name") or args.get("section_id") or args.get("doc_id") or ""
    )[:120]


def _tool_step(
    call: ToolCall, target: str, out: tools.ToolOutput, taken: list[tools.Evidence]
) -> Step:
    """一次工具调用 → 「查找过程」的一行. 文档 / 章节用名字, 不用 id (给人看的)."""
    if call.name == "search":
        return Step(
            kind="tool",
            tool="search",
            target=target,
            passages=len(out.evidence),
            docs=len({e.doc_id for e in out.evidence}),
        )
    if call.name == "read_section" and out.evidence:
        e = out.evidence[0]
        return Step(
            kind="tool", tool="read_section", target=e.where or e.filename, passages=len(taken)
        )
    if call.name == "get_outline":
        name = out.text.removeprefix("Outline of ").split(" (section_id", 1)[0]
        count = out.text.count("\n- ")
        return Step(kind="tool", tool="get_outline", target=name, sections=count)
    if call.name == "list_documents":
        return Step(kind="tool", tool="list_documents", docs=out.text.count("\n- "))
    if call.name == "list_topics":
        return Step(kind="tool", tool="list_topics", docs=out.text.count("\n- "))
    return Step(kind="tool", tool=call.name, target=target)


def after_agent(state: AgentState) -> str:
    return "tools" if state["pending"] else END


def after_tools(state: AgentState) -> str:
    return END if state["limited"] else "agent"


def build(gateway: LLMGateway, ctx: tools.ToolContext, on_usage: UsageHook) -> Any:
    graph = StateGraph(AgentState)
    graph.add_node("agent", partial(agent, gateway=gateway, on_usage=on_usage))
    graph.add_node("tools", partial(run_tools, ctx=ctx))
    graph.add_edge(START, "agent")
    graph.add_conditional_edges("agent", after_agent, ["tools", END])
    graph.add_conditional_edges("tools", after_tools, ["agent", END])
    return graph.compile()


async def research(
    gateway: LLMGateway,
    ctx: tools.ToolContext,
    question: str,
    first: list[tools.Evidence],
    on_usage: UsageHook,
) -> AsyncGenerator[Step | Found]:
    """跑一遍循环: 一边跑一边吐出「查找过程」的每一步, 最后吐出 Found (证据池).

    first: 先检索一次找到的原文 (判断难度时已经检索过了): 直接放进证据池当 E1…, 智能体从这里接着查.
    """
    run_started = time.perf_counter()
    input_tokens = output_tokens = cached_input_tokens = 0

    async def track_usage(completion: Completion) -> None:
        nonlocal input_tokens, output_tokens, cached_input_tokens
        input_tokens += completion.input_tokens
        output_tokens += completion.output_tokens
        cached_input_tokens += completion.cached_input_tokens
        await on_usage(completion)

    pool, _ = _admit([], first)
    state: AgentState = {
        "messages": [
            ChatMessage("user", prompts.question_message(question, format_evidence(pool, 1)))
        ],
        "evidence": pool,
        "pending": [],
        "calls": 0,
        "turns": 0,
        "executed_tool_calls": 0,
        "repeated_calls": 0,
        "tool_errors": 0,
        "seen": [],
        "planned": False,
        "limited": False,
        "stop_reason": "",
    }
    final: dict[str, Any] = dict(state)
    # 每一轮 agent + tools 是两步; 上限 6 次工具调用, 留足余量
    config = {"recursion_limit": 4 * MAX_TOOL_CALLS + 4}
    async for mode, chunk in build(gateway, ctx, track_usage).astream(
        state, config, stream_mode=["custom", "values"]
    ):
        if mode == "custom":
            yield chunk
        else:
            final = chunk
    raw_stop_reason = final.get("stop_reason")
    if raw_stop_reason == "model_error":
        stop_reason: Literal["model_finished", "tool_limit", "model_error"] = "model_error"
    elif raw_stop_reason == "tool_limit" or final["limited"]:
        stop_reason = "tool_limit"
    else:
        stop_reason = "model_finished"
    evidence = list(final["evidence"])
    # 汇总到外层 ask 根 Span，避免只能通过拼接多个子 Span 才能理解一次 Agent 运行。
    metrics.record_research_run(
        stop_reason=stop_reason,
        duration_ms=(time.perf_counter() - run_started) * 1000,
        tool_calls=int(final["calls"]),
        executed_tool_calls=int(final["executed_tool_calls"]),
        repeated_tool_calls=int(final["repeated_calls"]),
        tool_errors=int(final["tool_errors"]),
        evidence_count=len(evidence),
        evidence_chars=sum(len(item.text) for item in evidence),
        input_tokens=input_tokens,
        output_tokens=output_tokens,
        cached_input_tokens=cached_input_tokens,
    )
    tracing.annotate(
        **{
            "agent.turns": int(final["turns"]),
            "agent.tool_calls": int(final["calls"]),
            "agent.tool_calls.executed": int(final["executed_tool_calls"]),
            "agent.tool_calls.repeated": int(final["repeated_calls"]),
            "agent.tool_errors": int(final["tool_errors"]),
            "agent.evidence.count": len(evidence),
            "agent.evidence.chars": sum(len(item.text) for item in evidence),
            "agent.stop_reason": stop_reason,
            "agent.tokens.input": input_tokens,
            "agent.tokens.output": output_tokens,
            "agent.tokens.cached_input": cached_input_tokens,
            "agent.limited": bool(final["limited"]),
        }
    )
    yield Found(
        evidence=evidence,
        limited=bool(final["limited"]),
        stop_reason=stop_reason,
    )
