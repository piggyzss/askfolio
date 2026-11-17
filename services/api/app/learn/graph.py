"""搭一轮学习的图 (Day 10: 只有快速检查, 作答写死在输入里, 没有存档器).

    START → prepare_round → make_question → grade → record ─┬─ 还有下一题 → make_question
                                                            └─ 做完了 → summarize → END

和 docs/learning/langgraph-agent.md 里的 Agent 对照:
那张图的循环是模型驱动的 (模型说要工具才去 action);
这张图的循环是代码驱动的 (after_record 看题号). 用的是同一套积木: StateGraph, add_node, add_edge,
add_conditional_edges, compile.

接下来几天往这张图上加 (docs/ideas/learn-graph.md 第六节):
    Day 11  grade 前面加 wait_answer (interrupt 停下来等作答) + MongoDB 存档器
    Day 12  grade 之后加追问 (条件边 + 回到 wait_answer 的循环); 用自己的话讲, 闪卡
"""

from functools import partial

from langgraph.graph import END, START, StateGraph
from langgraph.graph.state import CompiledStateGraph

from app.learn import nodes
from app.learn.ports import PassageSource, QuestionWriter
from app.learn.state import Preference, RoundState, Scope

ROUND_LENGTH = 10  # 一轮 10 道题, 和前端一致


def build_round_graph(
    *, source: PassageSource, writer: QuestionWriter
) -> CompiledStateGraph[RoundState]:
    graph = StateGraph(RoundState)

    # 节点: 名字 + 函数. prepare_round 要用到外部依赖, 用 partial 把它们 "装" 进去,
    # 这样节点函数自己仍然只接收 state, 测试时换成假的依赖就行
    graph.add_node("prepare_round", partial(nodes.prepare_round, source=source, writer=writer))
    graph.add_node("make_question", nodes.make_question)
    graph.add_node("grade", nodes.grade)
    graph.add_node("record", nodes.record)
    graph.add_node("summarize", nodes.summarize)

    # 普通边: 做完一定去下一个
    graph.add_edge(START, "prepare_round")
    graph.add_edge("prepare_round", "make_question")
    graph.add_edge("make_question", "grade")
    graph.add_edge("grade", "record")
    # 条件边: 判断函数返回节点名, 列出所有可能的去处 (画图时用)
    graph.add_conditional_edges("record", nodes.after_record, ["make_question", "summarize"])
    graph.add_edge("summarize", END)

    # 编译成能运行的图. Day 11 在这里传 checkpointer=…, 一轮的状态就能存档、恢复
    return graph.compile()


def initial_state(
    scope: Scope, preference: Preference = "auto", answers: list[str] | None = None
) -> RoundState:
    """调用图时的输入. results 要给初始值 (空列表): reducer 往它后面追加"""
    state: RoundState = {
        "scope": scope,
        "preference": preference,
        "round_length": ROUND_LENGTH,
        "results": [],
    }
    if answers is not None:
        state["scripted_answers"] = answers
    return state
