"""故障演练开关 (只在开发环境): 让指定的某一步故意失败或变慢, 看用户看到什么、数据和日志对不对.

单元测试用假模型测的是 "一个函数出错时返回什么"; 演练是在真的服务上把一整条路走一遍:
界面上显示什么, 次数退没退, 练习还能不能接着做, 日志里有没有事件编号. 记录见 docs/engineering/fault-drills.md.

    ASKFOLIO_FAULTS="grade=error,follow_up=slow:20,sms=account" uv run uvicorn app.main:app --port 8010

模型的每一步 (步骤名见 app/llm/types.py 的 Step; * 表示所有步骤):
  error     一发请求就失败 —— 服务商 5xx / 限流, 或者超时重试都用完了 (LLMUnavailableError)
  midway    先吐一小段字, 再失败 —— 流到一半断了
  slow:N    等 N 秒, 再正常返回 —— 服务商很慢, 用户在等
  hang:N    等 N 秒, 再失败 —— 相当于超时
短信 (sms=):
  account   发验证码时阿里云说「欠费停机」(isv.OUT_OF_SERVICE), 走真的错误码处理
  down      发验证码时阿里云出了没见过的错

线上不能开: 配置校验 (app/core/config.py 的 _faults_only_in_development) 会拒绝启动.
"""

import asyncio
from collections.abc import AsyncGenerator
from functools import lru_cache

from app.core.config import get_settings
from app.core.errors import LLMUnavailableError
from app.llm.types import StreamEvent, TextDelta


@lru_cache
def _parsed(spec: str) -> dict[str, tuple[str, float]]:
    """ "grade=slow:20,sms=account" → {"grade": ("slow", 20.0), "sms": ("account", 0.0)}"""
    faults: dict[str, tuple[str, float]] = {}
    for item in filter(None, (part.strip() for part in spec.split(","))):
        target, _, rule = item.partition("=")
        kind, _, seconds = rule.partition(":")
        faults[target.strip()] = (kind.strip(), float(seconds or 0))
    return faults


def fault_for(target: str) -> tuple[str, float] | None:
    faults = _parsed(get_settings().faults)
    return faults.get(target) or (faults.get("*") if target != "sms" else None)


async def llm(events: AsyncGenerator[StreamEvent], step: str) -> AsyncGenerator[StreamEvent]:
    """包住一次模型调用的流: 这一步配了故障就按配置出错 / 变慢, 没配就原样转发."""
    fault = fault_for(step)
    try:
        if fault is not None:
            kind, seconds = fault
            if kind in ("slow", "hang"):
                await asyncio.sleep(seconds)
            if kind in ("error", "hang"):
                raise LLMUnavailableError(f"drill: {step} {kind}")
            if kind == "midway":
                yield TextDelta("…")
                raise LLMUnavailableError(f"drill: {step} failed midway")
        async for event in events:
            yield event
    finally:
        await events.aclose()


# 短信: 演练用的阿里云错误码
SMS_CODES = {"account": "isv.OUT_OF_SERVICE", "down": "drill.UNKNOWN"}
