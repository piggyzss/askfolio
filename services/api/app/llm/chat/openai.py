"""LLMGateway 的 OpenAI 协议实现: OpenAI, Gemini, DeepSeek, 通义千问, OpenRouter 共用这一个文件.

和 anthropic.py 做同样的三件翻译 (消息格式, 流, 异常), 只是换成了 Chat Completions:
  - system 提示词不是单独的参数, 而是消息列表里的第一条 {"role": "system"}
  - 流里每一块 (chunk) 的新文字在 choices[0].delta.content:
    choices 是候选回答的列表 (OpenAI 允许一次请求让模型生成好几份候选回答，参数 n 可以一次要几份), 我们只要一份, 所以取 [0];
    delta 是 "这一块新增的那段文字", 不开流式时同一位置是完整的 message.
    Claude 没有 choices (只出一份回答), 但一份回答分成多个内容块(content block)
    新增的文字在 content_block_delta 事件的 delta.text 里.
    两家叫法不同, 指的是同一个东西
  - token 用量要显式要 stream_options.include_usage, 它在最后一块里单独发 (那一块的 choices 是空的)
  - 生成参数 (GenerationOptions) 只在用户设了时才传, 没设就用服务商的默认值.
    OpenAI 的推理模型不接受 temperature, 由 build_gateway 告诉网关不传
    (providers.py 的 supports_temperature).
    输出上限的参数名各家不一样: OpenAI 新模型只认 max_completion_tokens, 其他兼容接口认 max_tokens,
    传错了直接 400 - 所以用哪个名字写在服务商目录里 (providers.py 的 max_tokens_param)
"""

import json
from collections.abc import AsyncGenerator, Sequence
from typing import Any

import openai
from openai import AsyncOpenAI
from openai.types.chat import ChatCompletionMessageParam

from app.core.errors import LLMUnavailableError, llm_status_error
from app.llm.providers import MaxTokensParam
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

# Chat Completions 的 finish_reason → 我们统一用的 stop_reason (和 Claude 的取值一致),
# 前端只认这一套: 被截断, 被拒答时才知道要提示用户
_STOP_REASONS = {"stop": "end_turn", "length": "max_tokens", "content_filter": "refusal"}


class OpenAIGateway:
    def __init__(
        self,
        *,
        api_key: str,
        base_url: str | None,
        model: str,
        timeout_seconds: float,
        max_tokens_param: MaxTokensParam = "max_tokens",
        send_temperature: bool = True,
    ) -> None:
        self._client = AsyncOpenAI(
            api_key=api_key,
            base_url=base_url,
            timeout=openai.Timeout(timeout_seconds, connect=5.0),
            max_retries=2,
        )
        self._model = model
        self._max_tokens_param = max_tokens_param
        self._send_temperature = send_temperature

    async def stream(
        self,
        *,
        system: str,
        messages: Sequence[ChatMessage],
        options: GenerationOptions = DEFAULT_OPTIONS,
    ) -> AsyncGenerator[StreamEvent]:
        # 这里管发出去
        # 这里组装消息列表
        # system：系统提示词，也就是规则。OpenAI协议中system是消息列表的第一条，所以这里先把它放进 params，再接上其他消息
        # Anthropic 不一样，system 是单独的参数，网关替你抹平了这个差别
        params: list[ChatCompletionMessageParam] = [{"role": "system", "content": system}]
        for m in messages:
            if m.role == "user":
                # user：用户说的话，我们的 RAG 把检索到的原文也拼在这里，和问题放在一起
                params.append({"role": "user", "content": m.content})
            else:
                # assistant：是历史里模型以前说过的话，由调用方重新发回给模型
                # 模型接口没有记忆，多轮对话时要把整段历史重发，历史里就有模型之前的回答，所以要用 assistant 标出来，告诉模型「这句是你上一轮说的」
                # 现在问答是单轮，messages 里只有一条 user
                params.append({"role": "assistant", "content": m.content})

        extra: dict[str, Any] = {}
        if options.temperature is not None and self._send_temperature:
            extra["temperature"] = options.temperature
        if options.max_tokens is not None:
            extra[self._max_tokens_param] = options.max_tokens

        model, stop_reason, tokens_in, tokens_out, cached = self._model, None, 0, 0, 0
        try:
            stream = await self._client.chat.completions.create(
                model=self._model, # 用哪个模型
                messages=params, #消息列表 - 模型能看到的全部内容，就是上下文窗口里装的东西
                stream=True, # 要流式返回，一段段推过来
                stream_options={"include_usage": True}, # 显式要求展示耗费Token, 它在最后一块里单独发 (那一块的 choices 是空的)
                **extra, # 采样参数
                # 以后要加的几个能力，也都是往这个请求里再加字段：
                #   "tools": [...],                         ← 原生工具调用
                #   "response_format": { "type": "json_schema", ... }   ← 原生结构化输出
                #   "reasoning_effort": "low"               ← 思考强度（OpenAI 的写法）
            )

            # 这里管收回来
            # 流式返回时，服务商会推回来一串小块（chunk），每块大致这样：
            # 块 1   { choices: [{ delta: { content: "退款" } }] }
            # 块 2   { choices: [{ delta: { content: "一般" } }] }
            # 块 3   { choices: [{ delta: { content: "在 3 个工作日内" } }] }
            # …
            # 块 n   { choices: [{ delta: {}, finish_reason: "stop" }] }        ← 写完了，以及为什么停
            # 最后   { choices: [], usage: { prompt_tokens: 812, completion_tokens: 27 } }   ← 用量单独一块
            async with stream:
                async for chunk in stream:
                    model = chunk.model or model
                    if chunk.usage:
                        tokens_in = chunk.usage.prompt_tokens
                        tokens_out = chunk.usage.completion_tokens
                        cached = _cached(chunk.usage)
                    if not chunk.choices:
                        continue
                    choice = chunk.choices[0]
                    if choice.delta.content:
                        yield TextDelta(choice.delta.content)
                    if choice.finish_reason:
                        stop_reason = _STOP_REASONS.get(choice.finish_reason, choice.finish_reason)
        # 异常处理：两类错误 -> 翻译成我们自己的错误
        # - 异常1: 连不上、超时
        except openai.APIConnectionError as e:  # 包括 APITimeoutError
            raise LLMUnavailableError("LLM request timed out or could not connect") from e
        # - 异常2: 服务商返回了错误状态码(400-500)
        except openai.APIStatusError as e:
            raise llm_status_error(e.status_code) from e

        # 最后一块，生成账单
        yield Completion(
            model=model,
            stop_reason=stop_reason,
            input_tokens=tokens_in,
            output_tokens=tokens_out,
            cached_input_tokens=cached,
        ) # 把最后一块拼成一个 Completion 发给调用方

    async def tool_turn(
        self,
        *,
        system: str,
        messages: Sequence[AgentMessage],
        tools: Sequence[ToolSchema],
        max_tokens: int,
    ) -> ToolTurn:
        specs: list[Any] = [
            {
                "type": "function",
                "function": {"name": t.name, "description": t.description, "parameters": t.parameters},
            }
            for t in tools
        ]
        extra: dict[str, Any] = {self._max_tokens_param: max_tokens}
        try:
            response = await self._client.chat.completions.create(
                model=self._model,
                messages=[{"role": "system", "content": system}, *_agent_messages(messages)],
                tools=specs,
                **extra,
            )
        except openai.APIConnectionError as e:
            raise LLMUnavailableError("LLM request timed out or could not connect") from e
        except openai.APIStatusError as e:
            raise llm_status_error(e.status_code) from e

        choice = response.choices[0]
        message = choice.message
        calls = [
            ToolCall(id=c.id, name=c.function.name, arguments=_arguments(c.function.arguments))
            for c in message.tool_calls or []
            if c.type == "function"
        ]
        # 整条回复原样留着下次发回去: Gemini 3 把「思考签名」放在 tool_calls 的扩展字段里,
        # 要求下一轮带回去, 只挑 content / tool_calls 两个字段会把它丢掉 (exclude_none 去掉空字段)
        raw = message.model_dump(exclude_none=True)
        usage = response.usage
        return ToolTurn(
            text=message.content or "",
            calls=calls,
            turn=AssistantTurn(raw=raw),
            completion=Completion(
                model=response.model or self._model,
                stop_reason=_STOP_REASONS.get(choice.finish_reason, choice.finish_reason),
                input_tokens=usage.prompt_tokens if usage else 0,
                output_tokens=usage.completion_tokens if usage else 0,
                cached_input_tokens=_cached(usage),
            ),
        )


def _cached(usage: Any) -> int:
    """输入里命中了缓存的 token 数. OpenAI 和 Gemini 是自动缓存 (不用改请求): 一次请求的开头和最近的请求
    一样长 (OpenAI 至少 1024 token), 这一段就按缓存价算. 报在 prompt_tokens_details.cached_tokens,
    有的服务商不报 (没有这个字段) → 0."""
    details = getattr(usage, "prompt_tokens_details", None) if usage else None
    return int(getattr(details, "cached_tokens", 0) or 0)


def _agent_messages(messages: Sequence[AgentMessage]) -> list[Any]:
    """带工具的对话 → OpenAI 的消息列表. 工具结果每个一条 role=tool 的消息, 用 tool_call_id 对上."""
    out: list[Any] = []
    for m in messages:
        if isinstance(m, ChatMessage):
            out.append({"role": m.role, "content": m.content})
        elif isinstance(m, AssistantTurn):
            out.append(m.raw)
        else:
            out.extend(
                {
                    "role": "tool",
                    "tool_call_id": r.call_id,
                    "content": f"Error: {r.content}" if r.is_error else r.content,
                }
                for r in m.results
            )
    return out


def _arguments(raw: str | None) -> dict[str, Any]:
    """工具参数是一段 JSON 字符串. 解析不了 / 不是对象: 当作空参数, 由工具层报「参数不对」给模型."""
    try:
        value = json.loads(raw or "{}")
    except json.JSONDecodeError:
        return {}
    return value if isinstance(value, dict) else {}
