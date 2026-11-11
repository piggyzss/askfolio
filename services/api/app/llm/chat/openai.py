"""LLMGateway 的 OpenAI 协议实现: OpenAI, Gemini, DeepSeek, 通义千问, OpenRouter 共用这一个文件.

和 anthropic.py 做同样的三件翻译 (消息格式, 流, 异常), 只是对面换成了 Chat Completions:
  - system 提示词不是单独的参数, 而是消息列表里的第一条 {"role": "system"}
  - 流里每一块是 choices[0].delta.content; token 用量要显式要 stream_options.include_usage,
    它在最后一块里单独发 (那一块的 choices 是空的)
  - 生成参数 (GenerationOptions) 只在用户设了时才传, 没设就用服务商的默认值.
    OpenAI 的推理模型不接受 temperature, 由 build_gateway 告诉网关不传
    (providers.py 的 supports_temperature).
    输出上限的参数名各家不一样: OpenAI 新模型只认 max_completion_tokens, 其他兼容接口认 max_tokens,
    传错了直接 400 - 所以用哪个名字写在服务商目录里 (providers.py 的 max_tokens_param)
"""

from collections.abc import AsyncGenerator, Sequence
from typing import Any

import openai
from openai import AsyncOpenAI
from openai.types.chat import ChatCompletionMessageParam

from app.errors import LLMUnavailableError, llm_status_error
from app.llm.providers import MaxTokensParam
from app.llm.types import (
    DEFAULT_OPTIONS,
    ChatMessage,
    Completion,
    GenerationOptions,
    StreamEvent,
    TextDelta,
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
        params: list[ChatCompletionMessageParam] = [{"role": "system", "content": system}]
        for m in messages:
            if m.role == "user":
                params.append({"role": "user", "content": m.content})
            else:
                params.append({"role": "assistant", "content": m.content})

        extra: dict[str, Any] = {}
        if options.temperature is not None and self._send_temperature:
            extra["temperature"] = options.temperature
        if options.max_tokens is not None:
            extra[self._max_tokens_param] = options.max_tokens

        model, stop_reason, tokens_in, tokens_out = self._model, None, 0, 0
        try:
            stream = await self._client.chat.completions.create(
                model=self._model,
                messages=params,
                stream=True,
                stream_options={"include_usage": True},
                **extra,
            )
            async with stream:
                async for chunk in stream:
                    model = chunk.model or model
                    if chunk.usage:
                        tokens_in = chunk.usage.prompt_tokens
                        tokens_out = chunk.usage.completion_tokens
                    if not chunk.choices:
                        continue
                    choice = chunk.choices[0]
                    if choice.delta.content:
                        yield TextDelta(choice.delta.content)
                    if choice.finish_reason:
                        stop_reason = _STOP_REASONS.get(choice.finish_reason, choice.finish_reason)
        except openai.APIConnectionError as e:  # 包括 APITimeoutError
            raise LLMUnavailableError("LLM request timed out or could not connect") from e
        except openai.APIStatusError as e:
            raise llm_status_error(e.status_code) from e

        yield Completion(
            model=model, stop_reason=stop_reason, input_tokens=tokens_in, output_tokens=tokens_out
        )
