"""给一次模型调用计时: 包住网关的流, 在最后的 Completion 上补上「哪一步」和两个耗时.

为什么包在流外面, 不写进各家网关: 计时和「哪一步」是调用方的事, 网关只管和服务商说话;
包在外面, 换服务商、测试里换成假网关, 计时照样有.

两个耗时 (毫秒, 从发出请求算起):
  first_token_ms - 收到第一个字. 用户盯着空白等的那段, 主要是服务商排队 + 读输入 (输入越长越慢)
  total_ms       - 写完. 再减去首字时间, 就是写输出用的时间 (输出越长越慢)
"""

import asyncio
import time
from collections.abc import AsyncGenerator
from dataclasses import replace

from app.core import faults, tracing
from app.llm.types import Completion, Step, StreamEvent, TextDelta


async def timed(
    events: AsyncGenerator[StreamEvent], step: Step, prompt: str | None = None
) -> AsyncGenerator[StreamEvent]:
    """prompt: 这次调用的输入 (只在允许记内容时进轨迹, 见 app/core/tracing.py).

    同时开一个 span「llm.<step>」, 属性按 OpenTelemetry 的 GenAI 约定命名 (gen_ai.*):
    看轨迹的工具 (Langfuse 等) 认得这些字段, 会显示成「一次模型调用」, 按 token 算费用.
    """
    start = time.perf_counter()
    first: int | None = None
    parts: list[str] = []
    # 故障演练 (只在开发环境): 这一步配了故障就按配置失败 / 变慢; 没配就原样转发
    events = faults.llm(events, step)
    span = tracing.start_root(
        f"llm.{step}", **{"gen_ai.operation.name": "chat", "askfolio.step": step}
    )
    tracing.content(span, "gen_ai.prompt", prompt)
    try:
        while True:
            try:
                # async generator 可能先在 HTTP 请求任务里 peek, 再由响应任务继续消费.
                # 只在每次拉取上游事件时激活 span, 不把 OTel Context 挂在跨 yield 的生成器上.
                with tracing.use(span):
                    event = await anext(events)
            except StopAsyncIteration:
                return
            if isinstance(event, TextDelta):
                if first is None:
                    first = _since(start)
                if tracing.content_enabled():
                    parts.append(event.text)
            elif isinstance(event, Completion):
                event = replace(event, step=step, first_token_ms=first, total_ms=_since(start))
                tracing.set_attributes(
                    span,
                    **{
                        "gen_ai.response.model": event.model,
                        "gen_ai.usage.input_tokens": event.input_tokens,
                        "gen_ai.usage.output_tokens": event.output_tokens,
                        "gen_ai.usage.cache_read.input_tokens": event.cached_input_tokens,
                        "gen_ai.response.finish_reasons": event.stop_reason,
                        "askfolio.first_token_ms": first,
                    },
                )
            yield event
    except (asyncio.CancelledError, GeneratorExit):
        # 用户取消请求或主动关闭流不是模型故障, 不应污染 LLM error 统计.
        tracing.set_attributes(span, **{"askfolio.stream.interrupted": True})
        raise
    except BaseException as error:
        tracing.fail(span, error)
        raise
    finally:
        tracing.content(span, "gen_ai.completion", "".join(parts))
        try:
            with tracing.use(span):
                await events.aclose()
        finally:
            span.end()


def _since(start: float) -> int:
    return round((time.perf_counter() - start) * 1000)
