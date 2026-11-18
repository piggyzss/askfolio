"""学习链路的图: 一轮里的循环, 停下来等作答 (interrupt), 三种题型的批改, 追问一次.

不调真模型: 出题用 FakeWriter (按题型出固定的题; 选择题的正确答案都是 1),
"用自己的话讲" 的批改用 FakeGrader (按剧本给结论).
存档器用内存的 (InMemorySaver): 图的行为和 MongoDB 的一样;
存进 MongoDB 的那部分在 test_learn_api.py 测.
"""

from collections.abc import Sequence

import pytest
from app.errors import LearnGenerationError, NothingToLearnError
from app.learn import nodes
from app.learn.graph import ROUND_LENGTH, build_round_graph, initial_state
from app.learn.ports import ExplainGrade
from app.learn.state import Mode, Passage, Preference, Question, Scope, SectionState, Verdict
from app.llm import Completion
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.types import Command

SCOPE: Scope = {"level": "document", "kb_id": "kb1", "document_id": "doc1"}


def passage(section_id: str, state: SectionState = "new") -> Passage:
    return {
        "section_id": section_id,
        "section_title": f"Section {section_id}",
        "document_title": "React handbook",
        "section_state": state,
        "text": f"Original text of section {section_id}.",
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
        self.drop = drop  # 故意少出几道, 测 "题数不对" 的情况

    async def write_batch(self, plan: Sequence[tuple[Passage, Mode]]) -> list[Question]:
        self.plans.append(list(plan))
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

    def __init__(self, verdicts: list[Verdict] | None = None) -> None:
        self.verdicts = list(verdicts or [])
        self.graded: list[str] = []
        self.follow_ups = 0

    async def grade_explanation(self, question, passages, answer) -> ExplainGrade:
        self.graded.append(answer)
        assert passages and passages[0]["section_id"] == question["section_id"]
        verdict = self.verdicts.pop(0) if self.verdicts else "right"
        missing = "" if verdict == "right" else "point B"
        return ExplainGrade(verdict=verdict, covered="point A", missing=missing)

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

    async def write_batch(self, plan):
        await self._called()
        return await self.writer.write_batch(plan)

    async def grade_explanation(self, *args):
        await self._called()
        return await self.grader.grade_explanation(*args)

    async def write_follow_up(self, *args):
        await self._called()
        return await self.grader.write_follow_up(*args)


def make_graph(source, writer, grader=None):
    return build_round_graph(
        source=source, writer=writer, grader=grader or FakeGrader(), checkpointer=InMemorySaver()
    )


CONFIG = {"configurable": {"thread_id": "round-1"}}


async def play(graph, answers: list[str], preference: Preference = "quick"):
    """开一轮, 依次交答案, 返回最后的状态快照"""
    await graph.ainvoke(initial_state(SCOPE, preference), CONFIG)
    for a in answers:
        await graph.ainvoke(Command(resume=a), CONFIG)
    return await graph.aget_state(CONFIG)


async def test_the_round_stops_at_the_first_question() -> None:
    graph = make_graph(FakeSource([passage("s1")]), FakeWriter())
    snapshot = await play(graph, [])
    # 停在 wait_answer 里: 下一个要执行的就是它, interrupt 带出了 "在等第几题"
    assert snapshot.next == ("wait_answer",)
    assert snapshot.tasks[0].interrupts[0].value == {"index": 0, "follow_up": None}
    assert snapshot.values["current"]["id"] == "q0"
    assert snapshot.values["results"] == []


async def test_a_whole_round_runs_through_and_records_every_answer() -> None:
    source = FakeSource([passage("s1"), passage("s2"), passage("s3")])
    writer = FakeWriter()
    graph = make_graph(source, writer)

    # 前 7 题选对 (1), 后 3 题选错 (0)
    snapshot = await play(graph, ["1"] * 7 + ["0"] * 3)
    final = snapshot.values

    assert snapshot.next == ()  # 走到了 END
    # 一次出完一整轮: 出题只调了一次. 恢复时只重跑 wait_answer, 不会把 prepare_round 再跑一遍
    assert len(writer.plans) == 1
    assert len(source.scopes) == 1
    assert len(final["questions"]) == ROUND_LENGTH
    # 循环跑了 10 圈: 每题一条作答记录 (results 的 reducer 是追加)
    assert len(final["results"]) == ROUND_LENGTH
    assert [r["right"] for r in final["results"]] == [True] * 7 + [False] * 3
    assert final["index"] == ROUND_LENGTH
    # 收获: 答对的收获, 答错的整道题 (连同讲解和原文出处) 进 "值得再看"
    summary = final["summary"]
    assert summary["right"] == 7
    assert summary["total"] == ROUND_LENGTH
    assert summary["understood"][0] == "Takeaway 0"
    assert [q["id"] for q in summary["review"]] == ["q7", "q8", "q9"]
    assert summary["review"][0]["sources"][0]["name"] == "handbook.md"


async def test_each_answer_moves_to_the_next_question() -> None:
    graph = make_graph(FakeSource([passage("s1")]), FakeWriter())
    snapshot = await play(graph, ["1", "2"])
    assert snapshot.values["index"] == 2
    assert snapshot.values["current"]["id"] == "q2"
    assert [r["answer"] for r in snapshot.values["results"]] == ["1", "2"]


async def test_odd_choice_answers_count_as_wrong_not_as_errors() -> None:
    graph = make_graph(FakeSource([passage("s1")]), FakeWriter())
    snapshot = await play(graph, ["²", " 1 ", "abc"])  # "²".isdigit() 是 True, int("²") 会报错
    assert [r["right"] for r in snapshot.values["results"]] == [False, True, False]


async def test_skipped_answers_count_as_worth_another_look() -> None:
    graph = make_graph(FakeSource([passage("s1")]), FakeWriter())
    snapshot = await play(graph, ["1"] + [""] * (ROUND_LENGTH - 1))  # 后面全跳过
    assert [r["right"] for r in snapshot.values["results"]] == [True] + [False] * (ROUND_LENGTH - 1)


async def test_passages_are_reused_in_turn_when_there_are_fewer_than_ten() -> None:
    graph = make_graph(FakeSource([passage("s1"), passage("s2")]), FakeWriter())
    snapshot = await play(graph, [])
    assert [q["section_id"] for q in snapshot.values["questions"][:4]] == ["s1", "s2", "s1", "s2"]


async def test_cards_are_self_rated() -> None:
    graph = make_graph(FakeSource([passage("s1")]), FakeWriter())
    snapshot = await play(graph, ["knew", "again"], preference="cards")
    assert [r["right"] for r in snapshot.values["results"]] == [True, False]


async def test_a_good_explanation_needs_no_follow_up() -> None:
    grader = FakeGrader(["right"])
    graph = make_graph(FakeSource([passage("s1")]), FakeWriter(), grader)
    snapshot = await play(graph, ["A and B"], preference="explain")
    assert grader.follow_ups == 0
    assert snapshot.values["index"] == 1  # 直接到了下一题
    first = snapshot.values["results"][0]
    assert (first["right"], first["followed_up"], first["covered"]) == (True, False, "point A")


async def test_a_missing_point_gets_one_follow_up() -> None:
    grader = FakeGrader(["missing", "right"])
    graph = make_graph(FakeSource([passage("s1")]), FakeWriter(), grader)

    # 第一次: 漏了要点 → 追问, 停回 wait_answer, 还是第 0 题
    snapshot = await play(graph, ["only A"], preference="explain")
    assert snapshot.next == ("wait_answer",)
    assert snapshot.values["index"] == 0
    assert snapshot.values["follow_up"] == "What about point B?"
    assert snapshot.tasks[0].interrupts[0].value == {"index": 0, "follow_up": "What about point B?"}
    assert snapshot.values["results"] == []

    # 第二次: 两次回答拼在一起批改 → 讲全了, 记一条 (追问过), 到下一题
    await graph.ainvoke(Command(resume="and B"), CONFIG)
    snapshot = await graph.aget_state(CONFIG)
    assert grader.graded == ["only A", "only A\n\nand B"]
    assert snapshot.values["index"] == 1
    assert snapshot.values["follow_up"] is None  # 新的一题, 追问清掉了
    result = snapshot.values["results"][0]
    assert (result["right"], result["followed_up"]) == (True, True)


async def test_only_one_follow_up_per_question() -> None:
    # 追问过还是漏了: 不再追问, 记成答错
    grader = FakeGrader(["missing", "missing"])
    graph = make_graph(FakeSource([passage("s1")]), FakeWriter(), grader)
    snapshot = await play(graph, ["only A", "still only A"], preference="explain")
    assert grader.follow_ups == 1
    assert snapshot.values["index"] == 1
    result = snapshot.values["results"][0]
    assert (result["right"], result["followed_up"], result["missing"]) == (False, True, "point B")


def test_question_types_are_decided_before_the_round() -> None:
    passages = [passage("s1", "new"), passage("s2", "review"), passage("s3", "star")]
    # 自动: 按每段原文所在那一节的掌握程度
    auto = [mode for _p, mode in nodes.plan_modes(passages, "auto", 3)]
    assert auto == ["quick", "explain", "cards"]
    # 设置里固定了一种: 全用它
    fixed = [mode for _p, mode in nodes.plan_modes(passages, "cards", 3)]
    assert fixed == ["cards"] * 3


async def test_a_writer_that_returns_the_wrong_number_of_questions_fails_loudly() -> None:
    graph = make_graph(FakeSource([passage("s1")]), FakeWriter(drop=1))
    with pytest.raises(LearnGenerationError, match="expected 10 questions, got 9"):
        await play(graph, [])


async def test_no_passages_means_no_round() -> None:
    graph = make_graph(FakeSource([]), FakeWriter())
    with pytest.raises(NothingToLearnError):
        await play(graph, [])


def test_the_graph_has_the_planned_shape() -> None:
    graph = build_round_graph(
        source=FakeSource([]), writer=FakeWriter(), grader=FakeGrader()
    ).get_graph()
    assert set(graph.nodes) == {
        "__start__",
        "prepare_round",
        "make_question",
        "wait_answer",
        "grade",
        "follow_up",
        "record",
        "summarize",
        "__end__",
    }
    edges = {(e.source, e.target) for e in graph.edges}
    assert ("make_question", "wait_answer") in edges
    assert ("wait_answer", "grade") in edges
    # grade 之后两条路: 追问 (再回 wait_answer) 或者记录
    assert ("grade", "follow_up") in edges
    assert ("grade", "record") in edges
    assert ("follow_up", "wait_answer") in edges
    # record 之后两条路: 回到 make_question (下一题) 或者去 summarize (做完了)
    assert ("record", "make_question") in edges
    assert ("record", "summarize") in edges
    assert ("summarize", "__end__") in edges
