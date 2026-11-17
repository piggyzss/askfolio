"""一轮学习的状态 (LangGraph 的 State): 所有节点共享的 "记事本".

设计见 docs/ideas/learn-graph.md 第三节. 形状和前端 apps/web/src/features/learn/utils/model.ts 的类型对应,
接上前端时只换数据来源, 不用改界面.

LangGraph 的规则: 节点返回 {字段: 新值}, 只更新它返回的字段.
没写 reducer 的字段直接覆盖;
results 写了 Annotated[..., operator.add], 节点返回的列表会**追加**到后面.

全用 TypedDict (普通字典 + 类型): 以后接存档器 (checkpointer) 时状态要能存进 MongoDB, 字典最省事.
"""

import operator
from typing import Annotated, Literal, NotRequired, TypedDict

# 三种题型 (和前端一致): 快速检查 (选择题) / 用自己的话讲 / 闪卡
Mode = Literal["quick", "explain", "cards"]
# 题型设置: 自动 (按这一节的掌握程度) 或者总是某一种
Preference = Literal["auto", "quick", "explain", "cards"]
# 章节的软状态, 四档 (规则见 docs/ideas/learning-loop.md)
SectionState = Literal["new", "learning", "familiar", "star"]
Verdict = Literal["right", "wrong", "missing"]


class Scope(TypedDict):
    """这一轮练什么: 一节 / 一份文档 / 整个知识库混合 / Ask 带过来的一问"""

    level: Literal["section", "document", "mixed", "question"]
    kb_id: str
    document_id: NotRequired[str]
    section_id: NotRequired[str]
    question: NotRequired[str]


class Passage(TypedDict):
    """要考的一段原文. 出题和批改都只看它: 讲解和出处必须来自原文, 不让模型凭空发挥"""

    section_id: str
    section_title: str
    document_title: str
    section_state: SectionState
    text: str


class Source(TypedDict):
    """讲解的出处: 文件名 + 原文里的一句 (highlight 是要标亮的那一段)"""

    name: str
    before: str
    highlight: str
    after: str


class Question(TypedDict):
    id: str
    kind: Literal["choice", "explain", "card"]
    section_id: str
    prompt: str  # 题目 / 闪卡正面
    choices: list[str] | None  # 选择题才有
    answer: int | str  # 选择题: 正确选项的下标; 用自己的话讲: 要点; 闪卡: 背面
    explanation: str  # 讲解, 带 [n] 角标
    sources: list[Source]  # 角标对应的原文
    takeaway: str  # 答对后的收获一句话


class Result(TypedDict):
    """一道题的作答记录. 以后算章节软状态, 显示 "答过的题" 都读它 (软状态读的时候再算, 不直接写)"""

    question_id: str
    section_id: str
    right: bool
    answer: str


class Summary(TypedDict):
    """这一轮的收获: 弄清楚的, 值得再看的 (带原文出处)"""

    right: int
    total: int
    understood: list[str]
    review: list[Question]


class RoundState(TypedDict):
    # ---- 开始时就定下的 (调用图时传进来)
    scope: Scope
    preference: Preference
    round_length: int
    # Day 10 临时: 作答先写死在输入里, 一题一个 (选择题是选项下标的字符串).
    # Day 11 换成 interrupt: 停下来等用户真的作答
    scripted_answers: NotRequired[list[str]]

    # ---- 跑的过程中变化的 (节点写)
    passages: NotRequired[list[Passage]]
    questions: NotRequired[list[Question]]  # 一次出好的一批题, 题型在出题时就定了
    index: NotRequired[int]  # 正在答第几题 (从 0 开始)
    current: NotRequired[Question | None]
    answer: NotRequired[str | None]
    verdict: NotRequired[Verdict | None]
    followed_up: NotRequired[bool]  # 这道题追问过没有 (Day 12 的追问用)
    results: Annotated[list[Result], operator.add]  # 每题一条, 只追加
    summary: NotRequired[Summary | None]
