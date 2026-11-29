"""学习相关测试共用的假东西: 假的原文、出题、批改 (不调模型, 结果固定), 假模型包成的 LLMTutor, 存档器.

图的测试 (test_learn_graph), 接口的测试 (test_learn_api, test_learn_adaptive),
切节和建议问题 (test_sections, test_suggestions) 都用它.
"""

import json
from collections.abc import Sequence
from typing import Any

from app.core.config import get_settings
from app.llm import Completion
from app.modules.learn.graph import checkpoint
from app.modules.learn.graph.ports import ExplainGrade
from app.modules.learn.graph.state import Mode, Passage, Question, Scope, SectionState, Verdict
from app.modules.learn.graph.tutor import LLMTutor
from langgraph.checkpoint.mongodb import MongoDBSaver
from tests.conftest import FakeLLM


def passage(section_id: str, state: SectionState = "new") -> Passage:
    return {
        "section_id": section_id,
        "section_title": f"Section {section_id}",
        "document_title": "React handbook",
        "section_state": state,
        "text": f"Original text of section {section_id}.",
        "doc_id": section_id.split(":")[0],
        "char_start": 0,
    }


class FakeSource:
    def __init__(self, passages: list[Passage]) -> None:
        self.passages = passages
        self.scopes: list[Scope] = []

    async def passages_for(self, scope: Scope) -> list[Passage]:
        self.scopes.append(scope)
        return self.passages


KIND = {"quick": "choice", "explain": "explain", "cards": "card"}


class FakeWriter:
    """按计划出题: 题型照计划; 选择题的正确答案是下标 1. 记下收到的计划, 方便断言"""

    def __init__(self, drop: int = 0) -> None:
        self.plans: list[list[tuple[Passage, Mode]]] = []
        self.learners: list[str] = []
        self.avoided: list[list[str]] = []  # 每次出题时带的 "已经出过的题干"
        self.drop = drop  # 故意少出几道, 测 "题数不对" 的情况

    async def write_batch(
        self, plan: Sequence[tuple[Passage, Mode]], learner: str = "", avoid: Sequence[str] = ()
    ) -> list[Question]:
        self.plans.append(list(plan))
        self.avoided.append(list(avoid))
        self.learners.append(learner)  # 出题时收到的「关于你」(测试看它有没有传到)
        questions: list[Question] = [
            {
                "id": f"q{i}",
                "kind": KIND[mode],  # type: ignore[typeddict-item]
                "section_id": p["section_id"],
                "prompt": f"Question {i} about {p['section_title']}",
                "choices": ["A", "B", "C"] if mode == "quick" else None,
                "answer": 1 if mode == "quick" else "point A; point B",
                "explanation": "Because the text says so [1].",
                "sources": [
                    {"name": "handbook.md", "before": "", "highlight": p["text"], "after": ""}
                ],
                "takeaway": f"Takeaway {i}",
            }
            for i, (p, mode) in enumerate(plan)
        ]
        return questions[: len(questions) - self.drop]


class FakeGrader:
    """批改 "用自己的话讲": 按剧本依次给结论 (剧本用完就一直 right). 记下每次收到的回答"""

    def __init__(self, verdicts: list[Verdict] | None = None, *, prepared: str = "") -> None:
        self.verdicts = list(verdicts or [])
        self.graded: list[str] = []
        self.follow_ups = 0
        # 批改时顺带写好的追问 (真的模型会给); 空 = 不给, 追问节点只好单独调 write_follow_up
        self.prepared = prepared

    async def grade_explanation(self, question, passages, answer) -> ExplainGrade:
        self.graded.append(answer)
        assert passages and passages[0]["section_id"] == question["section_id"]
        verdict = self.verdicts.pop(0) if self.verdicts else "right"
        missing = "" if verdict == "right" else "point B"
        follow_up = self.prepared if verdict == "missing" else ""
        return ExplainGrade(verdict=verdict, covered="point A", missing=missing, follow_up=follow_up)

    async def write_follow_up(self, question, passages, answer, missing) -> str:
        self.follow_ups += 1
        return f"What about {missing}?"


class FakeTutor:
    """出题 + 批改合在一个对象里 (接口测试的 Learning.tutor 要这样).

    on_usage: 每次 "调模型" 前报一次用量, 和真的 LLMTutor 一样 (测调用次数上限, 退不退额度)
    """

    def __init__(self, writer: FakeWriter, grader: FakeGrader, on_usage=None) -> None:
        self.writer, self.grader, self.on_usage = writer, grader, on_usage

    async def _called(self) -> None:
        if self.on_usage is not None:
            await self.on_usage(
                Completion(model="fake", stop_reason="end_turn", input_tokens=1, output_tokens=1)
            )

    async def write_batch(self, plan, learner="", avoid=()):
        await self._called()
        return await self.writer.write_batch(plan, learner, avoid)

    async def grade_explanation(self, *args):
        await self._called()
        return await self.grader.grade_explanation(*args)

    async def write_follow_up(self, *args):
        await self._called()
        return await self.grader.write_follow_up(*args)


PLATFORM: Any = object()  # "平台配了模型" 的占位: 假的出题批改不调它


def open_saver() -> MongoDBSaver:
    s = get_settings()
    return checkpoint._open(s.mongo_url, s.db_name)


def tutor_for(reply: object, *, split: int = 7):
    """假模型: 把 reply (JSON) 切成几段流式吐出; 记下每次的用量"""
    text = reply if isinstance(reply, str) else json.dumps(reply)
    chunks = [text[i : i + split] for i in range(0, len(text), split)]
    llm = FakeLLM(chunks)
    usage: list[Completion] = []

    async def on_usage(c: Completion) -> None:
        usage.append(c)

    return LLMTutor(llm, on_usage), llm, usage
