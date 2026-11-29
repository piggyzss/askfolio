"""压测用的假模型 (只在开发环境): ASKFOLIO_FAKE_LLM_SECONDS=5 时, 平台的模型换成它.

每次回答花 N 秒、一段一段地吐字, 和真模型的节奏差不多, 但不联网、不花钱.
用来回答「一个实例能同时扛多少个提问」(services/api/loadtest/): 真模型压测要花钱, 还会撞服务商的限速,
测出来的是服务商的上限, 不是我们自己的.

它放在全局闸门 (gate.py) 的里面, 和真模型一样要排队拿名额: 压测能看到闸门满了以后的表现.
"""

import asyncio
from collections.abc import AsyncGenerator, Sequence

from app.llm.types import (
    DEFAULT_OPTIONS,
    AgentMessage,
    AssistantTurn,
    ChatMessage,
    Completion,
    GenerationOptions,
    StreamEvent,
    TextDelta,
    ToolSchema,
    ToolTurn,
)

PIECES = 20  # 一次回答分几段吐出来


class FakeGateway:
    def __init__(self, seconds: float) -> None:
        self.seconds = seconds

    async def stream(
        self,
        *,
        system: str,
        messages: Sequence[ChatMessage],
        options: GenerationOptions = DEFAULT_OPTIONS,
    ) -> AsyncGenerator[StreamEvent]:
        for i in range(PIECES):
            await asyncio.sleep(self.seconds / PIECES)
            yield TextDelta(f"part {i} ")
        yield Completion(
            model="fake", stop_reason="end_turn", input_tokens=1000, output_tokens=PIECES * 2
        )

    async def tool_turn(
        self,
        *,
        system: str,
        messages: Sequence[AgentMessage],
        tools: Sequence[ToolSchema],
        max_tokens: int,
    ) -> ToolTurn:
        await asyncio.sleep(self.seconds / 4)
        return ToolTurn(
            text="",
            calls=[],
            turn=AssistantTurn(raw={"role": "assistant", "content": ""}),
            completion=Completion(
                model="fake", stop_reason="end_turn", input_tokens=500, output_tokens=10
            ),
        )
