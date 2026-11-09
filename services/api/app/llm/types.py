"""网关对外暴露的类型 - 业务代码只认这些, 不认任何 SDK 的类型.

为什么不直接用 anthropic SDK 的 MessageParam / RawMessageStreamEvent?
那样 SDK 的类型会渗进 service, router, 测试, 换供应商或 SDK 升级大版本时
要改的地方就遍布全项目. 自己定义一份最小的类型,
SDK 只出现在各自的网关文件里 (claude.py, openai_compat.py).
"""

from dataclasses import dataclass
from typing import Literal


@dataclass(frozen=True)
class ChatMessage:
    role: Literal["user", "assistant"]
    content: str


@dataclass(frozen=True)
class TextDelta:
    """流里的一小段文字. 前端收到就直接拼到屏幕上."""

    text: str


@dataclass(frozen=True)
class Completion:
    """流的最后一个事件: 这次调用的 "账单".

    stop_reason 告诉调用方回答是怎么结束的:
      end_turn   - 正常说完
      max_tokens - 被 llm_max_tokens 截断了
      refusal    - 模型出于安全原因拒绝回答
    model 是**实际**生成回答的模型: 开启了拒答兜底时, 它可能和请求的不一样.
    """

    model: str
    stop_reason: str | None
    input_tokens: int
    output_tokens: int


StreamEvent = TextDelta | Completion


@dataclass(frozen=True)
class GenerationOptions:
    """每次请求的生成参数 (用户在设置页调的). None = 不传, 用模型 / 网关自己的默认值.

    temperature 越低回答越稳定, 越高越发散. 范围 0-1: 各家都支持的区间 (OpenAI, Gemini 上限是 2).
    max_tokens  回答最长多少 token (超过就截断, stop_reason = max_tokens).
    """

    temperature: float | None = None
    max_tokens: int | None = None


DEFAULT_OPTIONS = GenerationOptions()
