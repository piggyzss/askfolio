"""LLM 网关的接口（第 6 层「外部依赖」的边界）。

业务代码只依赖这里的 LLMGateway 协议：
  - 生产环境注入 ClaudeGateway（app/llm/claude.py）
  - 测试里注入一个假实现，不联网、不花钱、结果可预测

Protocol 是「结构化类型」：任何类只要有一个签名对得上的 stream 方法，就算实现了它，
不需要继承。这和 TypeScript 的 interface 是同一个思路。
"""

from collections.abc import AsyncIterator, Sequence
from typing import Protocol

from app.llm.types import ChatMessage, StreamEvent


class LLMGateway(Protocol):
    def stream(self, *, system: str, messages: Sequence[ChatMessage]) -> AsyncIterator[StreamEvent]:
        """流式生成回答：先产出若干 TextDelta，最后恰好一个 Completion。

        出错时抛 app.errors 里的 LLMError 子类，而不是 SDK 自己的异常 ——
        调用方不应该知道底下用的是哪家 SDK。
        """
        ...
