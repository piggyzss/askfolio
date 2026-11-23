"""网关对外暴露的类型 - 业务代码只认这些, 不认任何 SDK 的类型.

为什么不直接用 anthropic SDK 的 MessageParam / RawMessageStreamEvent?
如果在业务代码中直接使用某个模型的SDK, 那么 SDK 的类型会渗进 router, service, 测试中
更换供应商或 SDK 升级大版本时, 要改的地方就遍布全项目. 
自己定义一份最小的类型, SDK 只出现在各自的网关文件里 (chat/anthropic.py, chat/openai.py).
"""

from dataclasses import dataclass
from typing import Literal

# 这个文件定义的类型分成三组: 发给模型的「输入」、模型返回的「输出」、以及生成参数

# --------------------------发给模型的输入--------------------------
# 不同网关各自把它翻译成 SDK 要的格式
@dataclass(frozen=True)
class ChatMessage:
    role: Literal["user", "assistant"]
    content: str

# 生成参数 - 用户在设置页调的 temperature 和 max_tokens
@dataclass(frozen=True)
class GenerationOptions:
    """每次请求的生成参数 (用户在设置页调的). None = 不传, 用模型 / 网关自己的默认值.

    temperature 越低回答越稳定, 越高越发散. 范围 0-1: 各家都支持的区间 (OpenAI, Gemini 上限是 2).
    max_tokens  回答最长多少 token (超过就截断, stop_reason = max_tokens).
    """

    temperature: float | None = None
    max_tokens: int | None = None

DEFAULT_OPTIONS = GenerationOptions()



# --------------------------模型返回的输出--------------------------
# 网关收到 SDK 的一块数据，就 yield TextDelta(text)给业务代码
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

    前四项由网关 (各家服务商) 填; 后三项网关不管, 由调用方用 app/llm/timing.py 的 timed() 补上:
      step           - 这次调用是哪一步 (问答 / 出题 / 批改 ...), 统计成本时按它分组
      first_token_ms - 从发出请求到收到第一个字, 毫秒
      total_ms       - 从发出请求到写完, 毫秒
    """

    model: str
    stop_reason: str | None
    input_tokens: int
    output_tokens: int
    step: "Step | None" = None
    first_token_ms: int | None = None
    total_ms: int | None = None


# 调模型的每一步. 记进 llm_usage, 成本和耗时按它分组 (scripts/llm_costs.py)
Step = Literal[
    "ask",  # 问答
    "questions",  # 出一轮题
    "grade",  # 批改「用自己的话讲」
    "follow_up",  # 漏了要点时写追问
    "decide",  # 自适应的一轮: 决定下一步 (同时写好下一道题 / 讲解)
    "dictation",  # 语音作答的校对
    "sections",  # 没有标题的文档, 由模型切节
    "suggestions",  # 文档的建议问题
    "report",  # 学习报告的点评
]

# 网关 stream() 吐出来的每个事件
StreamEvent = TextDelta | Completion

# 下游拿到事件后，按类型分开处理：
# 遇到 TextDelta 就把文字拼起来，用来存问答历史；遇到 Completion 就记一条 token 用量
# if isinstance(event, TextDelta):
#     ...
# elif isinstance(event, Completion):
#     ...