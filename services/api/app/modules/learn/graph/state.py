"""一轮学习的状态 (LangGraph 的 State): 所有节点共享的 "记事本".

设计见 docs/ideas/agent/learn-graph.md 第三节.
形状和前端 packages/core/src/learn/model.ts 的类型对应,
接上前端时只换数据来源, 不用改界面.

LangGraph 的规则: 节点返回 {字段: 新值}, 只更新它返回的字段.
没写 reducer 的字段直接覆盖;
results 写了 Annotated[..., operator.add], 节点返回的列表会**追加**到后面.

全用 TypedDict (普通字典 + 类型): 状态每走完一个节点都由存档器 (checkpoint.py) 存进 MongoDB, 字典最省事.
"""

import operator
from typing import Annotated, Literal, NotRequired, TypedDict

# 三种题型 (和前端一致): 快速检查 (选择题) / 用自己的话讲 / 闪卡
Mode = Literal["quick", "explain", "cards"]
# 题型设置: 自动 (按这一节的掌握程度) 或者总是某一种
Preference = Literal["auto", "quick", "explain", "cards"]
# 章节的软状态, 五档 (规则见 app/modules/learn/graph/progress.py)
SectionState = Literal["new", "learning", "review", "familiar", "star"]
Verdict = Literal["right", "wrong", "missing"]


class Scope(TypedDict):
    """这一轮练什么: 一节 / 一份文档 / 整个知识库混合 / Ask 带过来的一问"""

    level: Literal["section", "document", "mixed", "question", "report"]  # report: 自适应的一轮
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
    # 这段原文在文档规范文本里从第几个字开始 (出处换算成原文位置, 点开能在文档里高亮)
    doc_id: str
    char_start: int


class Source(TypedDict):
    """讲解的出处: 文件名 + 原文里的一句 (highlight 是要标亮的那一段).
    doc_id + char_start / char_end: highlight 在文档规范文本里的位置, 点出处打开文档并高亮它;
    原文里没找到这一句, 或者不知道这段原文的位置时没有 (出处就不能点)"""

    name: str
    before: str
    highlight: str
    after: str
    doc_id: NotRequired[str]
    char_start: NotRequired[int]
    char_end: NotRequired[int]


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
    answer: str  # 用自己的话讲并且追问过: 两次的回答拼在一起
    followed_up: bool
    # 用自己的话讲的批改 (其他题型为 None): 讲到了什么, 漏了什么
    covered: str | None
    missing: str | None


class Summary(TypedDict):
    """这一轮的收获: 弄清楚的, 值得再看的 (带原文出处)"""

    right: int
    total: int
    understood: list[str]
    review: list[Question]


class Goal(TypedDict):
    """自适应的一轮的一个目标 = 一节 (开局时从学习报告里取, 见 app/modules/learn/graph/adaptive.py).
    练没练熟不存: 每次从这一轮的作答记录算 (goal_status), 和章节的软状态同一个思路"""

    section_id: str
    title: str
    document_title: str
    state: SectionState  # 开局时这一节的软状态 (报告里的)
    missed: NotRequired[str]  # 报告里这一节最近答错的那道题 (给模型和界面看)


class Lesson(TypedDict):
    """讲解卡: 同一个目标连错两次时, 模型可以先用原文讲一讲 (不算题, 不计对错)"""

    section_id: str
    text: str  # 三五句, 带 [1]
    sources: list[Source]


Action = Literal["ask", "teach", "finish"]


class RoundState(TypedDict):
    # ---- 开始时就定下的 (调用图时传进来)
    scope: Scope
    preference: Preference
    round_length: int  # 固定的一轮: 题数; 自适应: 题数上限
    # 「用自己的话讲」漏了要点时追问一次 (学习设置的 follow_up);
    # 没有这个字段 = 追问 (以前开的轮)
    allow_follow_up: NotRequired[bool]
    # 自适应的一轮 (docs/ideas/agent/adaptive-tutor.md): 没有这个字段的是固定的一轮
    mode: NotRequired[Literal["fixed", "adaptive"]]
    goals: NotRequired[list[Goal]]
    # 记忆 (memory 模块): 开局时取出的、关于这个学习者的几条 (薄弱点、偏好、目标), 交给模型决定下一步时参考
    learner_notes: NotRequired[list[str]]
    # 关于你 (learner_profile 模块): 身份 + 这个知识库的用途, 已经包成系统提示词里的一段. 出题时接在提示词后面;
    # 没有这个字段 / 空字符串 = 没选过 (以前开的轮也是这样)
    learner: NotRequired[str]

    # ---- 跑的过程中变化的 (节点写)
    passages: NotRequired[list[Passage]]
    questions: NotRequired[list[Question]]  # 一次出好的一批题, 题型在出题时就定了
    index: NotRequired[int]  # 正在答第几题 (从 0 开始)
    current: NotRequired[Question | None]
    # 用户这道题的作答 (wait_answer 停下来等到的).
    # 选择题: 选项下标; 闪卡: knew / again; 用自己的话讲: 用户写的话
    answer: NotRequired[str | None]
    verdict: NotRequired[Verdict | None]
    # 用自己的话讲的批改: 讲到了什么, 漏了哪一点 (verdict = missing 时追问它)
    covered: NotRequired[str | None]
    missing: NotRequired[str | None]
    followed_up: NotRequired[bool]  # 这道题追问过没有: 每道题最多追问一次
    follow_up: NotRequired[str | None]  # 追问的那句话 (追问时, 前端在原题下面显示它)
    # 批改时顺带写好的追问 (漏了要点时): 追问节点直接用它, 不用再调一次模型. 空 = 要单独调
    prepared_follow_up: NotRequired[str | None]
    first_answer: NotRequired[str | None]  # 追问前的第一次回答 (批改追问时和第二次拼在一起看)
    results: Annotated[list[Result], operator.add]  # 每题一条, 只追加
    summary: NotRequired[Summary | None]

    # ---- 自适应的一轮才有 (decide 节点写)
    action: NotRequired[Action | None]  # 模型这一步的决定; finish 是代码判断的
    note: NotRequired[str | None]  # 给用户看的一句决策说明 ("这个你已经稳了, 换到 ……")
    lesson: NotRequired[Lesson | None]  # 正在显示的讲解卡 (等用户点 "懂了")
    lessons: NotRequired[Annotated[list[Lesson], operator.add]]  # 讲过的, 每个目标最多一张
    wrap_up: NotRequired[bool]  # 模型调用快到上限: 下一次决策直接收尾 (服务层写)
