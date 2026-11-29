"""学习链路的图: 一轮里的循环, 停下来等作答 (interrupt), 三种题型的批改, 追问一次.

不调真模型: 出题用 FakeWriter (按题型出固定的题; 选择题的正确答案都是 1),
"用自己的话讲" 的批改用 FakeGrader (按剧本给结论).
存档器用内存的 (InMemorySaver): 图的行为和 MongoDB 的一样;
存进 MongoDB 的那部分在 test_learn_api.py 测.
"""


import pytest
from app.core.errors import LearnGenerationError, NothingToLearnError
from app.modules.learn.graph import nodes
from app.modules.learn.graph.graph import ROUND_LENGTH, build_round_graph, initial_state
from app.modules.learn.graph.state import Preference, Scope
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.types import Command
from tests.learn_fakes import FakeGrader, FakeSource, FakeWriter, passage

SCOPE: Scope = {"level": "document", "kb_id": "kb1", "document_id": "doc1"}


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
    # 出题分两次: 开局写前两道, 轮到第 3 题时写其余的 (没给 rest, 当场写).
    # 恢复时只重跑 wait_answer, 不会把 prepare_round 再跑一遍
    assert [len(p) for p in writer.plans] == [nodes.FIRST_BATCH, ROUND_LENGTH - nodes.FIRST_BATCH]
    assert len(source.scopes) == 1
    assert len(final["questions"]) == ROUND_LENGTH
    # 两批接着编号, 不撞号; 第二批带着第一批的题干, 让模型别出一样的
    assert [q["id"] for q in final["questions"]] == [f"q{i}" for i in range(ROUND_LENGTH)]
    assert writer.avoided[1] == [q["prompt"] for q in final["questions"][: nodes.FIRST_BATCH]]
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


class FakeRest:
    """后台写好的其余题目: 给什么就取到什么, 记下被取过几次"""

    def __init__(self, questions) -> None:
        self.questions = questions
        self.taken: list[str] = []

    async def take(self, round_id: str):
        self.taken.append(round_id)
        return self.questions


async def test_the_rest_written_in_the_background_is_used_without_another_model_call() -> None:
    writer = FakeWriter()
    first = await nodes.write_rest(  # 用同一个假出题器先写好 "后台的那一批"
        {**initial_state(SCOPE, "quick"), "passages": [passage("s1")], "questions": []},
        FakeWriter(),
    )
    rest = FakeRest(first[nodes.FIRST_BATCH :])
    graph = build_round_graph(
        source=FakeSource([passage("s1")]),
        writer=writer,
        grader=FakeGrader(),
        rest=rest,
        checkpointer=InMemorySaver(),
    )
    snapshot = await play(graph, ["1"] * 3)
    assert rest.taken == ["round-1"]  # 轮到第 3 题时按这一轮的 id 取了一次
    assert len(writer.plans) == 1  # 图里只写了开局那两道
    assert snapshot.values["current"]["id"] == "q3"
    assert len(snapshot.values["questions"]) == ROUND_LENGTH


async def test_a_rest_of_the_wrong_size_is_rewritten_on_the_spot() -> None:
    writer = FakeWriter()
    graph = build_round_graph(
        source=FakeSource([passage("s1")]),
        writer=writer,
        grader=FakeGrader(),
        rest=FakeRest([]),  # 取到的不对 (比如题数设置改过): 不用它, 当场写
        checkpointer=InMemorySaver(),
    )
    snapshot = await play(graph, ["1"] * 2)
    assert len(writer.plans) == 2
    assert len(snapshot.values["questions"]) == ROUND_LENGTH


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
    snapshot = await play(graph, ["1"] * 2)  # 到第 3 题: 其余的题写进来了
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


async def test_follow_up_written_while_grading_saves_a_call() -> None:
    """批改时顺带写好了追问 (真的模型会这样): 追问节点直接用, 不再调一次模型 (少等一次来回)."""
    grader = FakeGrader(["missing"], prepared="Which other point does the passage make?")
    graph = make_graph(FakeSource([passage("s1")]), FakeWriter(), grader)
    snapshot = await play(graph, ["only A"], preference="explain")
    assert snapshot.values["follow_up"] == "Which other point does the passage make?"
    assert grader.follow_ups == 0  # write_follow_up 没被调用
    # 下一题开始时, 上一题顺带写好的追问也清掉
    await graph.ainvoke(Command(resume="and B"), CONFIG)
    snapshot = await graph.aget_state(CONFIG)
    assert snapshot.values["index"] == 1
    assert snapshot.values.get("prepared_follow_up") is None


async def test_only_one_follow_up_per_question() -> None:
    # 追问过还是漏了: 不再追问, 记成答错
    grader = FakeGrader(["missing", "missing"])
    graph = make_graph(FakeSource([passage("s1")]), FakeWriter(), grader)
    snapshot = await play(graph, ["only A", "still only A"], preference="explain")
    assert grader.follow_ups == 1
    assert snapshot.values["index"] == 1
    result = snapshot.values["results"][0]
    assert (result["right"], result["followed_up"], result["missing"]) == (False, True, "point B")


async def test_no_follow_up_when_it_is_turned_off() -> None:
    """学习设置里关了追问: 漏了要点直接记下 (没答对, 留着漏的那一点), 进下一题."""
    grader = FakeGrader(["missing"])
    graph = make_graph(FakeSource([passage("s1")]), FakeWriter(), grader)
    await graph.ainvoke(initial_state(SCOPE, "explain", follow_up=False), CONFIG)
    await graph.ainvoke(Command(resume="only A"), CONFIG)
    snapshot = await graph.aget_state(CONFIG)
    assert grader.follow_ups == 0
    assert snapshot.values["index"] == 1
    result = snapshot.values["results"][0]
    assert (result["right"], result["followed_up"], result["missing"]) == (False, False, "point B")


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
    with pytest.raises(LearnGenerationError, match="expected 2 questions, got 1"):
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
