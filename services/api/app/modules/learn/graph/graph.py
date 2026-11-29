"""搭一轮学习的图.

    START → prepare_round → make_question → wait_answer → grade
                                 ▲               ▲ (interrupt)  │
                                 │               │              ├─ 漏了要点, 没追问过 → follow_up ┐
                                 │               └──────────────┼─────────────────────────────────┘
                                 │                              └─ 否则 → record ┬─ 做完 → summarize
                                 └─────────── 还有下一题 ────────────────────────┘        ↓
                                                                                          END

和 docs/learning/agent/langgraph-agent.md 里的 Agent 对照:
那张图的循环是模型驱动的 (模型说要工具才去 action);
这张图的循环是代码驱动的 (after_record 看题号). 用的是同一套积木: StateGraph, add_node, add_edge,
add_conditional_edges, compile.

开局只写前两道题 (nodes.FIRST_BATCH), 其余的由服务层在后台写, make_question 轮到时取进状态.

一轮跨很多次 HTTP 请求 (开一轮, 每题交一次答案), 中间进程可能重启, 所以要存档器 (checkpointer):
每走完一个节点, LangGraph 把整个状态存一次, 用 thread_id (= 这一轮的 id) 区分是哪一轮.
wait_answer 里的 interrupt 让图停下, 下一个请求用同一个 thread_id 接着跑.

两个循环, 都是条件边:
    小循环  grade → follow_up → wait_answer   同一道题追问一次 ("用自己的话讲" 漏了要点)
    大循环  record → make_question            下一道题
"""

from functools import partial

from langgraph.checkpoint.base import BaseCheckpointSaver
from langgraph.graph import END, START, StateGraph
from langgraph.graph.state import CompiledStateGraph

from app.modules.learn.graph import nodes
from app.modules.learn.graph.ports import Grader, PassageSource, QuestionWriter, RestOfRound
from app.modules.learn.graph.state import Preference, RoundState, Scope

ROUND_LENGTH = 10  # 一轮默认 10 道题; 学习设置里能改 (5 / 10 / 15 / 20), 开一轮时传进 initial_state


def build_round_graph(
    *,
    source: PassageSource,
    writer: QuestionWriter,
    grader: Grader,
    rest: RestOfRound | None = None,
    checkpointer: BaseCheckpointSaver[str] | None = None,
) -> CompiledStateGraph[RoundState]:
    """checkpointer: 线上是 MongoDB (app/modules/learn/graph/checkpoint.py), 测试里是内存的.
    没有存档器时 interrupt 停下来以后就恢复不了 (只有画图, 看结构时这么用).
    rest: 开局之后后台写好的其余题目 (nodes.make_question 取); 不给就在轮到第 3 题时当场写."""
    graph = StateGraph(RoundState)

    # 节点: 名字 + 函数. prepare_round 要用到外部依赖, 用 partial 把它们 "装" 进去,
    # 这样节点函数自己仍然只接收 state, 测试时换成假的依赖就行
    graph.add_node("prepare_round", partial(nodes.prepare_round, source=source, writer=writer))
    graph.add_node("make_question", partial(nodes.make_question, writer=writer, rest=rest))
    graph.add_node("wait_answer", nodes.wait_answer)
    graph.add_node("grade", partial(nodes.grade, grader=grader))
    graph.add_node("follow_up", partial(nodes.follow_up, grader=grader))
    graph.add_node("record", nodes.record)
    graph.add_node("summarize", nodes.summarize)

    # 普通边: 做完一定去下一个
    graph.add_edge(START, "prepare_round")
    graph.add_edge("prepare_round", "make_question")
    graph.add_edge("make_question", "wait_answer")
    graph.add_edge("wait_answer", "grade")
    graph.add_conditional_edges("grade", nodes.after_grade, ["follow_up", "record"])
    graph.add_edge("follow_up", "wait_answer")
    # 条件边: 判断函数返回节点名, 列出所有可能的去处 (画图时用)
    graph.add_conditional_edges("record", nodes.after_record, ["make_question", "summarize"])
    graph.add_edge("summarize", END)

    # 编译成能运行的图. 传了存档器, 每一步的状态都会存下来, 停下后能用同一个 thread_id 接着跑.
    # 存档默认是 durability="async": 存档在后台写, 下一个节点不用等它写完 (调用结束前一定写完)
    return graph.compile(checkpointer=checkpointer)


def initial_state(
    scope: Scope,
    preference: Preference = "auto",
    round_length: int = ROUND_LENGTH,
    follow_up: bool = True,
) -> RoundState:
    """调用图时的输入. results 要给初始值 (空列表): reducer 往它后面追加"""
    return {
        "scope": scope,
        "preference": preference,
        "round_length": round_length,
        "allow_follow_up": follow_up,
        "results": [],
    }
