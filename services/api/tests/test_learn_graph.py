"""学习链路的图 (Day 10): 线性图 + 一轮里的循环, 只有快速检查, 用假的原文和假的出题跑通一整轮.

不调真模型: 出题用 FakeWriter (按计划出固定的选择题, 正确答案都是 1),
作答写死在输入里 (scripted_answers). Day 11 加 interrupt 以后, 作答改成停下来等.
"""

from collections.abc import Sequence

import pytest
from app.learn import nodes
from app.learn.graph import ROUND_LENGTH, build_round_graph, initial_state
from app.learn.state import Mode, Passage, Question, Scope, SectionState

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


class FakeWriter:
    """按计划出题: 每道都是选择题, 正确答案是第 1 个选项 (下标 1). 记下收到的计划, 方便断言"""

    def __init__(self, drop: int = 0) -> None:
        self.plans: list[list[tuple[Passage, Mode]]] = []
        self.drop = drop  # 故意少出几道, 测 "题数不对" 的情况

    async def write_batch(self, plan: Sequence[tuple[Passage, Mode]]) -> list[Question]:
        self.plans.append(list(plan))
        questions: list[Question] = [
            {
                "id": f"q{i}",
                "kind": "choice",
                "section_id": p["section_id"],
                "prompt": f"Question {i} about {p['section_title']}",
                "choices": ["A", "B", "C"],
                "answer": 1,
                "explanation": "Because the text says so [1].",
                "sources": [
                    {"name": "handbook.md", "before": "", "highlight": p["text"], "after": ""}
                ],
                "takeaway": f"Takeaway {i}",
            }
            for i, (p, _mode) in enumerate(plan)
        ]
        return questions[: len(questions) - self.drop]


async def test_a_whole_round_runs_through_and_records_every_answer() -> None:
    source = FakeSource([passage("s1"), passage("s2"), passage("s3")])
    writer = FakeWriter()
    graph = build_round_graph(source=source, writer=writer)

    # 前 7 题选对 (1), 后 3 题选错 (0)
    answers = ["1"] * 7 + ["0"] * 3
    final = await graph.ainvoke(initial_state(SCOPE, "quick", answers))

    # 一次出完一整轮: 出题只调了一次, 10 道
    assert len(writer.plans) == 1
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


async def test_skipped_answers_count_as_worth_another_look() -> None:
    graph = build_round_graph(source=FakeSource([passage("s1")]), writer=FakeWriter())
    final = await graph.ainvoke(initial_state(SCOPE, "quick", ["1", ""]))  # 只答了两题
    assert [r["right"] for r in final["results"]] == [True] + [False] * (ROUND_LENGTH - 1)


async def test_passages_are_reused_in_turn_when_there_are_fewer_than_ten() -> None:
    writer = FakeWriter()
    graph = build_round_graph(source=FakeSource([passage("s1"), passage("s2")]), writer=writer)
    final = await graph.ainvoke(initial_state(SCOPE, "quick", ["1"] * ROUND_LENGTH))
    assert [q["section_id"] for q in final["questions"][:4]] == ["s1", "s2", "s1", "s2"]


def test_question_types_are_decided_before_the_round() -> None:
    passages = [passage("s1", "new"), passage("s2", "learning"), passage("s3", "star")]
    # 自动: 按每段原文所在那一节的掌握程度
    auto = [mode for _p, mode in nodes.plan_modes(passages, "auto", 3)]
    assert auto == ["quick", "explain", "cards"]
    # 设置里固定了一种: 全用它
    fixed = [mode for _p, mode in nodes.plan_modes(passages, "cards", 3)]
    assert fixed == ["cards"] * 3


async def test_a_writer_that_returns_the_wrong_number_of_questions_fails_loudly() -> None:
    graph = build_round_graph(source=FakeSource([passage("s1")]), writer=FakeWriter(drop=1))
    with pytest.raises(ValueError, match="expected 10 questions, got 9"):
        await graph.ainvoke(initial_state(SCOPE, "quick", []))


async def test_no_passages_means_no_round() -> None:
    graph = build_round_graph(source=FakeSource([]), writer=FakeWriter())
    with pytest.raises(ValueError, match="no passages"):
        await graph.ainvoke(initial_state(SCOPE, "quick", []))


def test_the_graph_has_the_planned_shape() -> None:
    graph = build_round_graph(source=FakeSource([]), writer=FakeWriter()).get_graph()
    assert set(graph.nodes) == {
        "__start__",
        "prepare_round",
        "make_question",
        "grade",
        "record",
        "summarize",
        "__end__",
    }
    edges = {(e.source, e.target) for e in graph.edges}
    # record 之后两条路: 回到 make_question (下一题) 或者去 summarize (做完了)
    assert ("record", "make_question") in edges
    assert ("record", "summarize") in edges
    assert ("summarize", "__end__") in edges
