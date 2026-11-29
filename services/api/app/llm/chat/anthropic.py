"""LLMGateway 的 Anthropic 协议实现 (Claude). 全项目只有这个文件 import anthropic.

它负责三件事:
  1. 消息格式：把我们自己的 ChatMessage 翻译成 SDK 的请求格式
  2. 流：把 SDK 的流翻译成 TextDelta / Completion
  3. 异常：把 SDK 的异常翻译成 LLMError 的三个子类

超时和重试交给 SDK 的客户端配置, 不自己写循环:
  - timeout: 流式请求里 read 超时是 "两个数据块之间最多等多久".
    模型一直在吐字, 回答再长也不会超时; 卡住不动才会.
  - max_retries=2: SDK 只在**还没开始收到数据**时重试 (连接失败, 429, 5xx).
    流已经开始后断掉不能自动重试 - 前面那半段文字已经发给用户了, 重来会重复.

提示词缓存 (prompt caching): 系统提示词那一块带 cache_control. 服务商把「从开头到这个标记」的内容
存几分钟, 下一个请求开头一字不差时直接读缓存: 这部分输入按约 0.05-0.1 倍计费, 首字也更快.
  - 缓存是「前缀匹配」: 请求按 工具 → 系统提示词 → 消息 的顺序拼, 标记前的内容差一个字就整段不算.
    所以标记放在系统提示词末尾: 系统提示词 (出题、批改、教练的规则) 是常量, 所有用户一样, 能跨用户命中;
    每次不同的原文段落和问题都在后面的消息里
  - 第一次写缓存贵一点 (约 1.25 倍), 之后读到一次就赚回来. 太短的前缀 (几百个 token 以下) 服务商不缓存, 也不报错
  - 智能体 (tool_turn) 每一步都把之前所有的工具结果重发一遍, 越往后越长: 最后一条消息也打一个标记
    (_cached_messages). 下一步的请求开头和这一步一字不差, 之前的历史整段读缓存, 只有新加的工具结果算全价.
    一个请求最多 4 个标记, 这里只用 2 个 (系统提示词 + 最后一条)
  - Anthropic 的 input_tokens 只算没命中缓存的部分; 这里换算成「输入总数」, 命中的部分另记在 cached_input_tokens,
    和 OpenAI 兼容接口的口径一样 (openai.py 的 _cached)
"""

from collections.abc import AsyncGenerator, Sequence
from typing import Any

import anthropic
from anthropic import AsyncAnthropic
from anthropic.types.beta import BetaMessageParam, BetaTextBlockParam

from app.core.errors import LLMUnavailableError, llm_status_error
from app.llm.types import (
    DEFAULT_OPTIONS,
    AgentMessage,
    AssistantTurn,
    ChatMessage,
    Completion,
    GenerationOptions,
    StreamEvent,
    TextDelta,
    ToolCall,
    ToolSchema,
    ToolTurn,
)


def _cached_system(system: str) -> list[BetaTextBlockParam]:
    """系统提示词写成一个带缓存标记的文本块 (理由见文件开头)."""
    return [{"type": "text", "text": system, "cache_control": {"type": "ephemeral"}}]


def _cached_messages(params: list[Any]) -> list[Any]:
    """给最后一条消息的最后一块打缓存标记 (理由见文件开头). 不改传进来的对象: 模型的回复要原样发回."""
    if not params:
        return params
    last = dict(params[-1])
    content = last["content"]
    if isinstance(content, str):
        blocks: list[Any] = [{"type": "text", "text": content}]
    else:
        blocks = [b if isinstance(b, dict) else b.model_dump() for b in content]
    blocks[-1] = {**blocks[-1], "cache_control": {"type": "ephemeral"}}
    last["content"] = blocks
    return [*params[:-1], last]


def _completion(model: str, stop_reason: str | None, usage: Any) -> Completion:
    read = int(getattr(usage, "cache_read_input_tokens", 0) or 0)
    written = int(getattr(usage, "cache_creation_input_tokens", 0) or 0)
    return Completion(
        model=model,
        stop_reason=stop_reason,
        input_tokens=usage.input_tokens + read + written,
        output_tokens=usage.output_tokens,
        cached_input_tokens=read,
    )


# 拒答兜底 (server-side fallback): 模型出于安全原因拒绝时, 由 API 在同一次请求里
# 自动换一个模型接着答. "default" 表示由 Anthropic 按拒答类别选兜底模型, 我们不用维护模型列表.
# 这是 beta 功能, 所以下面走 client.beta.messages.
_FALLBACK_BETA = "server-side-fallback-2026-07-01"


def _to_param(m: ChatMessage) -> BetaMessageParam:
    # 分两支写, mypy 才能确定每个字典对应 SDK 的哪一种消息类型
    if m.role == "user":
        return {"role": "user", "content": m.content}
    return {"role": "assistant", "content": m.content}


def _agent_param(m: AgentMessage) -> Any:
    """带工具的对话里的一条 → SDK 的消息.

    模型的工具调用回复 (AssistantTurn) 原样发回: 里面可能有思考块 (thinking), 新的模型要求
    原封不动传回去, 少一块、改一个字都不行. 工具结果放在同一条 user 消息里, 一个 tool_use 对一个
    tool_result (id 对上); 拆成几条消息, 模型以后就不爱一次调好几个工具了.
    """
    if isinstance(m, ChatMessage):
        return _to_param(m)
    if isinstance(m, AssistantTurn):
        return {"role": "assistant", "content": m.raw}
    return {
        "role": "user",
        "content": [
            {
                "type": "tool_result",
                "tool_use_id": r.call_id,
                "content": r.content,
                "is_error": r.is_error,
            }
            for r in m.results
        ],
    }


class AnthropicGateway:
    def __init__(
        self,
        *,
        api_key: str,
        model: str,
        max_tokens: int,
        timeout_seconds: float,
        tuned: bool,
    ) -> None:
        self._client = AsyncAnthropic(
            # 显式传 key, 不让 SDK 去读 ANTHROPIC_API_KEY 或本机 profile -
            # 行为只由 ASKFOLIO_ 配置决定, 本地和线上一致
            api_key=api_key,
            timeout=anthropic.Timeout(timeout_seconds, connect=5.0),
            max_retries=2,
        )
        self._model = model
        self._max_tokens = max_tokens
        # tuned: 平台自己的 key 才加 effort 和拒答兜底这些调优参数 -
        # 它们是按平台选的那个模型调的; 用户自己选的模型不一定支持, 传了反而 400
        self._tuned = tuned

    # async def：声明「这个函数中途可能要停下来等」
    # 函数体里有 yield，所以它是异步生成器：调用 stream(...) 只拿到一个生成器对象
    # 函数体一行都还没跑；调用方用 async for（或 anext）向它要第一个值时，才开始执行
    # await / async for：真正停下来等的地方。停在这里时，程序不会卡死，会切去执行别的任务
    async def stream(
        self,
        *,
        system: str,
        messages: Sequence[ChatMessage],
        options: GenerationOptions = DEFAULT_OPTIONS,
    ) -> AsyncGenerator[StreamEvent]:
        # temperature 不传: 较新的 Claude 模型开着思考 (thinking), 不接受自定义的采样参数,
        # 传了可能直接 400 - 用户的提问会因为一个可选参数整个失败. 设置页上也写明了 Claude 不用它.
        # 输出上限照常生效: 用户设了就用用户的, 没设用平台配置的 llm_max_tokens
        max_tokens = options.max_tokens or self._max_tokens
        # 问答是聊天类任务: effort=low 让模型少想多答, 首字更快, token 更省.
        # Sonnet 5.5 的思考 (thinking) 默认开着, 但思考内容不返回, 我们只转发正文.
        tuning: dict[str, Any] = (
            {"output_config": {"effort": "low"}, "betas": [_FALLBACK_BETA], "fallbacks": "default"}
            if self._tuned
            else {}
        )
        try:
            async with self._client.beta.messages.stream(
                model=self._model,
                max_tokens=max_tokens,
                system=_cached_system(system),
                messages=[_to_param(m) for m in messages],
                **tuning,
            ) as stream:
                # message_start  { message: { usage: { input_tokens: 812, ... } } }
                # content_block_delta …（文字）
                # message_delta    { delta: { stop_reason: "end_turn" }, usage: { output_tokens: 27 } }
                async for text in stream.text_stream:
                    # 函数里只要出现 yield，它就不再是普通函数，而是一个生成器（generator）：
                    # 不是一次性算完返回一个结果，而是一边算一边一个个往外推
                    yield TextDelta(text)
                final = await stream.get_final_message()
        except anthropic.APIConnectionError as e:  # 包括 APITimeoutError
            raise LLMUnavailableError("LLM request timed out or could not connect") from e
        except anthropic.APIStatusError as e:
            raise llm_status_error(e.status_code) from e

        # 代码里没有手动去读这两个事件，是 SDK 替你拼好的。流结束后调一次 get_final_message()，拿到的就是拼好的完整消息
        yield _completion(final.model, final.stop_reason, final.usage)

    async def tool_turn(
        self,
        *,
        system: str,
        messages: Sequence[AgentMessage],
        tools: Sequence[ToolSchema],
        max_tokens: int,
    ) -> ToolTurn:
        # 调优参数和问答一样 (平台的 key 才加): effort=low 让模型少想快决定, 拒答兜底.
        # 不强制调工具 (tool_choice 默认 auto): 新的 Claude 不接受强制, 而且「够了就不调」正是我们要的
        tuning: dict[str, Any] = (
            {"output_config": {"effort": "low"}, "betas": [_FALLBACK_BETA], "fallbacks": "default"}
            if self._tuned
            else {}
        )
        try:
            response = await self._client.beta.messages.create(
                model=self._model,
                max_tokens=max_tokens,
                system=_cached_system(system),
                messages=_cached_messages([_agent_param(m) for m in messages]),
                tools=[
                    {"name": t.name, "description": t.description, "input_schema": t.parameters}
                    for t in tools
                ],
                **tuning,
            )
        except anthropic.APIConnectionError as e:
            raise LLMUnavailableError("LLM request timed out or could not connect") from e
        except anthropic.APIStatusError as e:
            raise llm_status_error(e.status_code) from e

        # stop_reason: tool_use = 要调工具; end_turn = 说完了; refusal / max_tokens = 没有工具调用,
        # 当作「不再查」处理 (带着已有的原文去回答)
        calls = [
            ToolCall(id=b.id, name=b.name, arguments=dict(b.input))
            for b in response.content
            if b.type == "tool_use"
        ]
        text = "".join(b.text for b in response.content if b.type == "text")
        return ToolTurn(
            text=text,
            calls=calls,
            turn=AssistantTurn(raw=response.content),
            completion=_completion(response.model, response.stop_reason, response.usage),
        )
