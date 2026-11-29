"""网关对外暴露的类型 - 业务代码只认这些, 不认任何 SDK 的类型.

为什么不直接用 anthropic SDK 的 MessageParam / RawMessageStreamEvent?
如果在业务代码中直接使用某个模型的SDK, 那么 SDK 的类型会渗进 router, service, 测试中
更换供应商或 SDK 升级大版本时, 要改的地方就遍布全项目. 
自己定义一份最小的类型, SDK 只出现在各自的网关文件里 (chat/anthropic.py, chat/openai.py).
"""

from dataclasses import dataclass
from typing import Any, Literal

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
    # input_tokens 里有多少是从服务商的提示词缓存里读的 (便宜很多, 见 app/llm/chat/anthropic.py 开头).
    # input_tokens 永远是输入的总数 (含缓存的部分), 各家的口径在网关里统一成这样
    cached_input_tokens: int = 0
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
    "agent",  # 智能体式检索: 模型决定下一步查什么 (一次问答里可能有好几次)
    "photo",  # 拍照上传: 把一页照片照抄成文字 (app/llm/vision.py)
    "condense",  # 多轮问答: 把追问改写成独立的问题 (只用来检索)
    "compact",  # 多轮问答: 旧的轮次压缩成摘要
    "coding",  # 编程题: 出题 (题目、参考答案、测试), 没全过时写一句提示
    "graph",  # 知识点图谱 (GraphRAG): 抽取概念和关系、给每组写摘要
    "agenda",  # 每日后台 Agent: 写首页「今天」的一句提醒
    "memory",  # 记忆的后台整理: 从最近的作答和提问里提炼、合并、删除记忆
    "exam",  # 按样卷出题: 读样卷的格式、出一部分题、批改简答题 (app/modules/learn/exams/)
]

# 网关 stream() 吐出来的每个事件
StreamEvent = TextDelta | Completion


# -------------------------- 工具调用 (tool calling) --------------------------
# 智能体式检索用: 模型不直接回答, 而是说「我要调哪个工具, 参数是什么」, 我们执行完把结果发回去,
# 它再决定下一步 (docs/learning/agent/langgraph-agent.md 第一部分). 两种协议各实现一份 (chat/*.py).


@dataclass(frozen=True)
class ToolSchema:
    """给模型看的一个工具: 名字, 什么时候用, 参数格式 (JSON Schema)."""

    name: str
    description: str
    parameters: dict[str, Any]


@dataclass(frozen=True)
class ToolCall:
    """模型要调的一个工具. id 由服务商给, 结果发回去时要带上它 (对上是哪一次调用)."""

    id: str
    name: str
    arguments: dict[str, Any]


@dataclass(frozen=True)
class ToolResult:
    call_id: str
    content: str
    is_error: bool = False


@dataclass(frozen=True)
class AssistantTurn:
    """模型的一次「工具调用回复」, 原样留着下次发回去.

    raw 是服务商自己的格式 (Anthropic: 内容块列表; OpenAI 兼容: assistant 消息), 只有产生它的
    那个网关读得懂. 为什么不翻译成我们自己的格式: 新的模型 (Claude 的思考块、Gemini 的思考签名)
    要求把上一轮的回复**原封不动**发回去, 翻译一遍就会丢东西.
    """

    raw: Any


@dataclass(frozen=True)
class ToolResults:
    """执行完的一批工具结果 (这一轮模型要的全部): 一起发回去, 不要拆开."""

    results: tuple[ToolResult, ...]


# 带工具的对话里的一条: 用户的话 / 模型的工具调用回复 / 工具结果
AgentMessage = ChatMessage | AssistantTurn | ToolResults


@dataclass(frozen=True)
class ToolTurn:
    """一次带工具的调用的结果.

    calls 为空 = 模型不再调工具 (它觉得够了), text 是它最后说的话 (我们只当作「自查」的一句).
    turn 要原样追加进对话, 下一次调用时发回去. completion 是这次调用的账单 (记进 llm_usage).
    """

    text: str
    calls: list[ToolCall]
    turn: AssistantTurn
    completion: Completion

# 下游拿到事件后，按类型分开处理：
# 遇到 TextDelta 就把文字拼起来，用来存问答历史；遇到 Completion 就记一条 token 用量
# if isinstance(event, TextDelta):
#     ...
# elif isinstance(event, Completion):
#     ...