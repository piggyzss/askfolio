"""LLM 网关的接口 (第 6 层 "外部依赖" 的边界).

业务代码只依赖这里的 LLMGateway 协议:
  - 生产环境按协议注入 AnthropicGateway (anthropic.py) 或 OpenAIGateway (openai.py)
  - 测试里注入一个假实现, 不联网, 不花钱, 结果可预测

返回类型是 AsyncGenerator 而不只是 AsyncIterator: 调用方要能 aclose() 提前关掉它
(用户点了停止, 开头就出错), 把关闭传到 SDK, 断开和模型服务商的连接, 不再计费.

Protocol 是 "结构化类型": 任何类只要有一个签名对得上的 stream 方法, 就算实现了它,
不需要继承. 这和 TypeScript 的 interface 是同一个思路.
"""

from collections.abc import AsyncGenerator, Sequence
from typing import Protocol

from app.llm.types import (
    DEFAULT_OPTIONS,
    AgentMessage,
    ChatMessage,
    GenerationOptions,
    StreamEvent,
    ToolSchema,
    ToolTurn,
)


class LLMGateway(Protocol):
    def stream(
        self,
        *,
        system: str,
        messages: Sequence[ChatMessage],
        options: GenerationOptions = DEFAULT_OPTIONS,
    ) -> AsyncGenerator[StreamEvent]:
        """流式生成回答: 先产出若干 TextDelta, 最后恰好一个 Completion.

        options: 用户调的生成参数. 某家不支持的参数由各自的网关决定不传, 调用方不用管.

        出错时抛 app.core.errors 里的 LLMError 子类, 而不是 SDK 自己的异常 -
        调用方不应该知道底下用的是哪家 SDK.
        """
        ...

    async def tool_turn(
        self,
        *,
        system: str,
        messages: Sequence[AgentMessage],
        tools: Sequence[ToolSchema],
        max_tokens: int,
    ) -> ToolTurn:
        """带工具调用一次 (不流式): 模型要么要调工具 (calls 不为空), 要么说它够了.

        智能体式检索的每一步都用它 (app/modules/ask/agent/). 不流式: 中间这几步用户只看
        「查找过程」里的一行行, 不看模型的原话; 等完整回复再解析工具参数也更稳.
        出错的约定和 stream 一样.
        """
        ...
