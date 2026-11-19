"""给一次模型调用计时: 包住网关的流, 在最后的 Completion 上补上「哪一步」和两个耗时.

为什么包在流外面, 不写进各家网关: 计时和「哪一步」是调用方的事, 网关只管和服务商说话;
包在外面, 换服务商、测试里换成假网关, 计时照样有.

两个耗时 (毫秒, 从发出请求算起):
  first_token_ms - 收到第一个字. 用户盯着空白等的那段, 主要是服务商排队 + 读输入 (输入越长越慢)
  total_ms       - 写完. 再减去首字时间, 就是写输出用的时间 (输出越长越慢)
"""

import time
from collections.abc import AsyncGenerator
from dataclasses import replace

from app import faults
from app.llm.types import Completion, Step, StreamEvent, TextDelta


async def timed(events: AsyncGenerator[StreamEvent], step: Step) -> AsyncGenerator[StreamEvent]:
    start = time.perf_counter()
    first: int | None = None
    # 故障演练 (只在开发环境): 这一步配了故障就按配置失败 / 变慢; 没配就原样转发
    events = faults.llm(events, step)
    try:
        async for event in events:
            if isinstance(event, TextDelta) and first is None:
                first = _since(start)
            elif isinstance(event, Completion):
                event = replace(event, step=step, first_token_ms=first, total_ms=_since(start))
            yield event
    finally:
        # 调用方提前停下 (用户点了停止) 时, 也要关掉里面的流, 让 SDK 释放连接
        await events.aclose()


def _since(start: float) -> int:
    return round((time.perf_counter() - start) * 1000)
