"""结构化输出: 调一次模型, 要一个 JSON 对象回来.

出题, 批改, 追问 (app/modules/learn/graph/tutor.py), 切节, 建议问题, 语音校对, 报告点评都走这里:
  1. 发提示词, 把流式返回的文字拼起来 (这些步骤不需要一个字一个字给用户看)
  2. 最后的 Completion 交给 on_usage 记一次用量 (带上 step 和耗时, 见 timing.py)
  3. 取出 JSON 对象. 不是 JSON (少了逗号, 没写完括号…): **再问一次**, 还不行才抛 LearnGenerationError
     (错误码沿用学习的那个: 最早只有出题用它). 被截断的不重试: 同样的上限再问一次, 多半还是写不完
字段对不对由调用方逐项校验: 每一步要的字段不一样.
"""

import asyncio
import json
from collections.abc import Awaitable, Callable
from typing import Any

from app.core.errors import LearnGenerationError, LLMUnavailableError
from app.core.logs import LogEvent, log_event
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
    "condense": 10,  # 多轮问答的改写: 用户在等, 超时就用原话检索
    "compact": 15,
    "exam": 90,
    "coding": 60,  # 一部分题 (最多 20 道) 一次出, 比一轮的 10 道多
}

# 回复不是合法 JSON 时一共问几次. 小模型 (比如 Gemini Flash-Lite) 偶尔会漏一个逗号:
# 2026-11-24 截图时开一轮练习就碰上过, 用户只能手动点「再试一次」. 再问一次几乎都能好, 多花一次调用的钱
JSON_ATTEMPTS = 2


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
    用户在等的步骤有时限 (DEADLINES, 每次调用各算各的), 超时按 "模型这会儿忙" 报.
    回复不是合法 JSON: 再问一次 (JSON_ATTEMPTS), 每次都记用量.
    """
    for attempt in range(1, JSON_ATTEMPTS + 1):
        text, stop = await _ask_once(gateway, on_usage, system, message, max_tokens, step=step)
        try:
            return parse_json(text)
        except LearnGenerationError as e:
            # 排查用: 为什么停 (refusal = 服务商的内容过滤拦下了) 和回了多少字 (0 = 空回复)
            detail = f"{e} (stop={stop}, chars={len(text)})"
            if attempt == JSON_ATTEMPTS:
                raise LearnGenerationError(detail) from e
            log_event(LogEvent.LLM_BAD_JSON_RETRY, step=step, error=detail)
    raise AssertionError("unreachable")  # 循环里要么 return 要么 raise


async def _ask_once(
    gateway: LLMGateway,
    on_usage: UsageHook,
    system: str,
    message: str,
    max_tokens: int,
    *,
    step: Step,
) -> tuple[str, str | None]:
    """调一次模型, 返回拼好的文字 (还没解析) 和为什么停. 被截断、超时在这里报错."""
    parts: list[str] = []
    truncated = False
    stop: str | None = None
    events = timed(
        gateway.stream(
            system=system,
            messages=[ChatMessage(role="user", content=message)],
            # 要稳定, 不要发散; 上限给够, 被截断的 JSON 解析不了
            options=GenerationOptions(temperature=0.3, max_tokens=max_tokens),
        ),
        step,
        prompt=f"{system}\n\n{message}",  # 只在允许记内容时进轨迹 (app/core/tracing.py)
    )
    deadline = DEADLINES.get(step)
    try:
        async with asyncio.timeout(deadline):  # None = 不限时
            async for event in events:
                if isinstance(event, TextDelta):
                    parts.append(event.text)
                elif isinstance(event, Completion):
                    await on_usage(event)
                    stop = event.stop_reason
                    truncated = stop == "max_tokens"
    except TimeoutError as e:
        raise LLMUnavailableError(f"{step} took longer than {deadline:.0f}s") from e
    finally:
        await events.aclose()
    if truncated:
        raise LearnGenerationError("model output was cut off")
    return "".join(parts), stop


def parse_json(text: str) -> Any:
    """模型有时会把 JSON 包在 ```json ... ``` 里, 或者前后多说一句: 取第一个 { 到最后一个 }."""
    start, end = text.find("{"), text.rfind("}")
    if start < 0 or end < start:
        raise LearnGenerationError("model reply has no JSON object")
    try:
        return json.loads(text[start : end + 1])
    except json.JSONDecodeError as e:
        raise LearnGenerationError(f"model reply is not valid JSON: {e}") from e
