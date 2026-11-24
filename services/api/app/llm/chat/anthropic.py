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
"""

from collections.abc import AsyncGenerator, Sequence
from typing import Any

import anthropic
from anthropic import AsyncAnthropic
from anthropic.types.beta import BetaMessageParam

from app.errors import LLMUnavailableError, llm_status_error
from app.llm.types import (
    DEFAULT_OPTIONS,
    ChatMessage,
    Completion,
    GenerationOptions,
    StreamEvent,
    TextDelta,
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
                system=system,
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
        yield Completion(
            model=final.model,
            stop_reason=final.stop_reason,
            input_tokens=final.usage.input_tokens,
            output_tokens=final.usage.output_tokens,
        )
