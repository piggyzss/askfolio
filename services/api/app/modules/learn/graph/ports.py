"""图要用到的两件外部的事, 写成接口 (Protocol): 节点只认接口, 不认具体实现.

    PassageSource   取出要考的原文片段           真的实现: app/modules/learn/services/passages.py (按章节取)
    QuestionWriter  按原文和题型, 一次出一批题     真的实现: app/modules/learn/graph/tutor.py (调 LLM 网关)
    Grader          批改 "用自己的话讲", 出追问     真的实现: 同上
    Coach           自适应的一轮: 决定下一步        真的实现: 同上 (docs/ideas/agent/adaptive-tutor.md)
    RestOfRound     固定的一轮: 开局之后在后台写好的其余题目
                                                  真的实现: app/modules/learn/rounds/services/rest.py

测试里换成假的实现, 不调模型也能把整张图跑通; 换实现时图不用改.
和问答链路一样: 业务代码只认自己定义的类型, 不认 SDK.
"""

from collections.abc import Sequence
from dataclasses import dataclass
from typing import Protocol

from app.modules.learn.graph.state import (
    Goal,
    Lesson,
    Mode,
    Passage,
    Question,
    Result,
    Scope,
    Verdict,
)


class PassageSource(Protocol):
    async def passages_for(self, scope: Scope) -> list[Passage]:
        """这一轮要考的原文片段.

        一节: 这一节的段落; 一份文档: 每节取一些; 混合 / 从提问带来的一问: 在整个知识库里均匀地挑
        """
        ...


class QuestionWriter(Protocol):
    async def write_batch(
        self, plan: Sequence[tuple[Passage, Mode]], learner: str = "", avoid: Sequence[str] = ()
    ) -> list[Question]:
        """一次出一批题: plan 里每一项是 (出自哪段原文, 用什么题型), 返回同样多、同样顺序的题.

        固定的一轮分两次写: 开局先写前 FIRST_BATCH 道 (nodes.py), 用户作答时后台写其余的.
        avoid: 这一轮已经出过的题干, 第二次写的时候别再出一样的 (原文不够时同一段会考两次)
        """
        ...


class RestOfRound(Protocol):
    async def take(self, round_id: str) -> list[Question] | None:
        """开局之后在后台写好的其余题目. 还在写就等它写完;
        没有 (写失败了, 进程重启了, 后台任务在别的实例上还没写完) 返回 None, 由 make_question 当场写."""
        ...


@dataclass(frozen=True)
class ExplainGrade:
    """用自己的话讲的批改结果.

    verdict  right: 要点都讲到了; missing: 讲对了一部分, 漏了要点 (会追问一次); wrong: 方向就不对
    covered  讲到了什么 (一句话, 给用户看)
    missing  漏了哪一点 (一句话; verdict 是 right 时为空)
    follow_up  verdict 是 missing 时顺带写好的追问 (一句话). 批改和追问合成一次调用, 省一次来回;
               空 = 模型没给, 追问节点再单独调一次 write_follow_up
    """

    verdict: Verdict
    covered: str
    missing: str
    follow_up: str = ""


class Grader(Protocol):
    async def grade_explanation(
        self, question: Question, passages: Sequence[Passage], answer: str
    ) -> ExplainGrade:
        """对照这道题的要点和原文, 判断用户讲到了没有. 只依据原文, 不依据模型自己的知识."""
        ...

    async def write_follow_up(
        self, question: Question, passages: Sequence[Passage], answer: str, missing: str
    ) -> str:
        """针对漏掉的那一点问一句 (不直接说出答案)."""
        ...


@dataclass(frozen=True)
class GoalView:
    """决策时模型看到的一个目标: 目标本身, 这一轮在它上面的作答, 它的原文, 讲过没有"""

    goal: Goal
    status: str  # practicing / known / later (app/modules/learn/graph/adaptive.py 的 goal_status)
    attempts: list[tuple[Question, Result]]
    passage: Passage
    taught: bool


@dataclass(frozen=True)
class Decision:
    """模型的一步决定 (自适应的一轮).

    action    ask: 出一道题 (question 有值); teach: 先讲一讲 (lesson 有值)
    note      给用户看的一句说明, 显示在题目 / 讲解卡上方
    规则 (题出自哪个目标, 能不能出闪卡, 能不能讲) 由 adaptive.py 的代码检查, 这里只管格式
    """

    action: str
    section_id: str
    note: str
    question: Question | None = None
    lesson: Lesson | None = None


class Coach(Protocol):
    async def decide(
        self,
        goals: Sequence[GoalView],
        remaining: int,
        question_id: str,
        notes: Sequence[str] = (),
    ) -> Decision:
        """看目标和这一轮的作答, 决定下一步: 出题 (同时写好这道题) 还是先讲一讲.

        remaining: 还能出几道题; question_id: 出题时这道题用的 id;
        notes: 记忆里关于这个学习者的几条 (以前的薄弱点、偏好)
        """
        ...


class Tutor(QuestionWriter, Grader, Coach, Protocol):
    """出题 + 批改 + 追问 + 决策: 真的实现是一个类同时做这几件事 (app/modules/learn/graph/tutor.py 的 LLMTutor)."""
