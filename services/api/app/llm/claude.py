"""LLMGateway 的 Claude 实现。全项目只有这个文件 import anthropic。

它负责三件事：
  1. 把我们自己的 ChatMessage 翻译成 SDK 的请求格式
  2. 把 SDK 的流翻译成 TextDelta / Completion
  3. 把 SDK 的异常翻译成 LLMError 的三个子类

超时和重试交给 SDK 的客户端配置，不自己写循环：
  - timeout：流式请求里 read 超时是「两个数据块之间最多等多久」。
    模型一直在吐字，回答再长也不会超时；卡住不动才会。
  - max_retries=2：SDK 只在**还没开始收到数据**时重试（连接失败、429、5xx）。
    流已经开始后断掉不能自动重试 —— 前面那半段文字已经发给用户了，重来会重复。
"""

from collections.abc import AsyncIterator, Sequence

import anthropic
from anthropic import AsyncAnthropic
from anthropic.types.beta import BetaMessageParam

from app.errors import LLMRequestError, LLMUnavailableError
from app.llm.types import ChatMessage, Completion, StreamEvent, TextDelta

# 拒答兜底（server-side fallback）：模型出于安全原因拒绝时，由 API 在同一次请求里
# 自动换一个模型接着答。"default" 表示由 Anthropic 按拒答类别选兜底模型，我们不用维护模型列表。
# 这是 beta 功能，所以下面走 client.beta.messages。
_FALLBACK_BETA = "server-side-fallback-2026-07-01"


def _to_param(m: ChatMessage) -> BetaMessageParam:
    # 分两支写，mypy 才能确定每个字典对应 SDK 的哪一种消息类型
    if m.role == "user":
        return {"role": "user", "content": m.content}
    return {"role": "assistant", "content": m.content}


class ClaudeGateway:
    def __init__(
        self, *, api_key: str, model: str, max_tokens: int, timeout_seconds: float
    ) -> None:
        self._client = AsyncAnthropic(
            # 显式传 key，不让 SDK 去读 ANTHROPIC_API_KEY 或本机 profile ——
            # 行为只由 ASKFOLIO_ 配置决定，本地和线上一致
            api_key=api_key,
            timeout=anthropic.Timeout(timeout_seconds, connect=5.0),
            max_retries=2,
        )
        self._model = model
        self._max_tokens = max_tokens

    async def stream(
        self, *, system: str, messages: Sequence[ChatMessage]
    ) -> AsyncIterator[StreamEvent]:
        try:
            async with self._client.beta.messages.stream(
                model=self._model,
                max_tokens=self._max_tokens,
                system=system,
                messages=[_to_param(m) for m in messages],
                # 问答是聊天类任务：low 让模型少想多答，首字更快、token 更省。
                # Sonnet 5.5 的思考（thinking）默认开着，但思考内容不返回，我们只转发正文。
                output_config={"effort": "low"},
                betas=[_FALLBACK_BETA],
                fallbacks="default",
            ) as stream:
                async for text in stream.text_stream:
                    yield TextDelta(text)
                final = await stream.get_final_message()
        except anthropic.APIConnectionError as e:  # 包括 APITimeoutError
            raise LLMUnavailableError("LLM request timed out or could not connect") from e
        except anthropic.APIStatusError as e:
            if e.status_code == 429 or e.status_code >= 500:
                raise LLMUnavailableError(f"LLM is busy (HTTP {e.status_code})") from e
            raise LLMRequestError(f"LLM rejected the request (HTTP {e.status_code})") from e

        yield Completion(
            model=final.model,
            stop_reason=final.stop_reason,
            input_tokens=final.usage.input_tokens,
            output_tokens=final.usage.output_tokens,
        )
