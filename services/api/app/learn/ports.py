"""图要用到的两件外部的事, 写成接口 (Protocol): 节点只认接口, 不认具体实现.

    PassageSource   取出要考的原文片段           真的实现: app/learn/passages.py (从父块里取)
    QuestionWriter  按原文和题型, 一次出一批题     真的实现: app/learn/tutor.py (调 LLM 网关)
    Grader          批改 "用自己的话讲", 出追问     真的实现: 同上

测试里换成假的实现, 不调模型也能把整张图跑通; 换实现时图不用改.
和问答链路一样: 业务代码只认自己定义的类型, 不认 SDK.
"""

from collections.abc import Sequence
from dataclasses import dataclass
from typing import Protocol

from app.learn.state import Mode, Passage, Question, Scope, Verdict


class PassageSource(Protocol):
    async def passages_for(self, scope: Scope) -> list[Passage]:
        """这一轮要考的原文片段.

        一节: 这一节的段落; 一份文档: 每节取一些; 混合: 按 Next up 规则挑节
        """
        ...


class QuestionWriter(Protocol):
    async def write_batch(self, plan: Sequence[tuple[Passage, Mode]]) -> list[Question]:
        """一次出一批题: plan 里每一项是 (出自哪段原文, 用什么题型), 返回同样多、同样顺序的题.

        一次调用出完一整轮 (docs/ideas/learn-graph.md 第七节): 后面每道题都不用再等模型.
        """
        ...


@dataclass(frozen=True)
class ExplainGrade:
    """用自己的话讲的批改结果.

    verdict  right: 要点都讲到了; missing: 讲对了一部分, 漏了要点 (会追问一次); wrong: 方向就不对
    covered  讲到了什么 (一句话, 给用户看)
    missing  漏了哪一点 (一句话; verdict 是 right 时为空)
    """

    verdict: Verdict
    covered: str
    missing: str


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


class Tutor(QuestionWriter, Grader, Protocol):
    """出题 + 批改 + 追问: 真的实现是一个类同时做这三件事 (app/learn/tutor.py 的 LLMTutor)."""
