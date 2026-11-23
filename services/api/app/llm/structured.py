"""结构化输出: 调一次模型, 要一个 JSON 对象回来.

出题, 批改, 追问 (app/learn/tutor.py), 切节, 建议问题, 语音校对, 报告点评都走这里:
  1. 发提示词, 把流式返回的文字拼起来 (这些步骤不需要一个字一个字给用户看)
  2. 最后的 Completion 交给 on_usage 记一次用量 (带上 step 和耗时, 见 timing.py)
  3. 取出 JSON 对象. 被截断 / 不是 JSON: 抛 LearnGenerationError (错误码沿用学习的那个: 最早只有出题用它)
字段对不对由调用方逐项校验: 每一步要的字段不一样.
"""

import asyncio
import json
from collections.abc import Awaitable, Callable
from typing import Any

from app.errors import LearnGenerationError, LLMUnavailableError
from app.llm.chat import LLMGateway
from app.llm.timing import timed
from app.llm.types import ChatMessage, Completion, GenerationOptions, Step, TextDelta

# 每次调用完怎么记用量: 调用方给 (谁, 用谁的 key, 记在哪个知识库下, 由调用方决定)
UsageHook = Callable[[Completion], Awaitable[None]]

# 每一步最多等多久 (秒), 从发请求到写完. 到时间就报 "模型这会儿忙" (LLMUnavailableError, 可以重试).
# 为什么要有: SDK 的超时是 "两段数据之间最多等 60 秒", 还会自动重试 2 次 —— 服务商卡住时用户最坏要等 3 分钟
# (故障演练, 2026-11-19). 时限按量到的耗时给足余量 (scripts/llm_costs.py): 批改平时 2 秒、慢的 6 秒;
# 出一轮题 4–5 秒. 用户不在等的后台步骤 (切节, 建议问题) 不设.
DEADLINES: dict[Step, float] = {
    "grade": 20,
    "follow_up": 20,
    "decide": 30,
    "dictation": 20,
    "report": 30,
    "questions": 60,
}


async def ask_json(
    gateway: LLMGateway,
    on_usage: UsageHook,
    system: str,
    message: str,
    max_tokens: int,
    *,
    step: Step,
) -> Any:
    """调一次模型, 要一个 JSON 对象回来. 出题, 批改, 追问, 切节, 建议问题, 校对, 报告点评都走这里.

    流式返回的文字拼起来 (不需要一个字一个字给用户看); 最后的 Completion 记一次用量
    (带上 step 和耗时, 见 app/llm/timing.py); 被截断 (max_tokens) 的输出解析不了, 直接报错.
    用户在等的步骤有总时限 (DEADLINES), 超时按 "模型这会儿忙" 报.
    """
    parts: list[str] = []
    truncated = False
    events = timed(
        gateway.stream(
            system=system,
            messages=[ChatMessage(role="user", content=message)],
            # 要稳定, 不要发散; 上限给够, 被截断的 JSON 解析不了
            options=GenerationOptions(temperature=0.3, max_tokens=max_tokens),
        ),
        step,
    )
    deadline = DEADLINES.get(step)
    try:
        async with asyncio.timeout(deadline):  # None = 不限时
            async for event in events:
                if isinstance(event, TextDelta):
                    parts.append(event.text)
                elif isinstance(event, Completion):
                    await on_usage(event)
                    truncated = event.stop_reason == "max_tokens"
    except TimeoutError as e:
        raise LLMUnavailableError(f"{step} took longer than {deadline:.0f}s") from e
    finally:
        await events.aclose()
    if truncated:
        raise LearnGenerationError("model output was cut off")
    return parse_json("".join(parts))


def parse_json(text: str) -> Any:
    """模型有时会把 JSON 包在 ```json ... ``` 里, 或者前后多说一句: 取第一个 { 到最后一个 }."""
    start, end = text.find("{"), text.rfind("}")
    if start < 0 or end < start:
        raise LearnGenerationError("model reply has no JSON object")
    try:
        return json.loads(text[start : end + 1])
    except json.JSONDecodeError as e:
        raise LearnGenerationError(f"model reply is not valid JSON: {e}") from e
