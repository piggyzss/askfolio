"""自适应的一轮: 从学习报告进入, 每一步由模型决定 "出什么题 / 先讲一讲".

设计见 docs/ideas/agent/adaptive-tutor.md.

和固定的一轮 (graph.py) 的区别只在 "下一步做什么":
固定的一轮开局一次出好 10 道题, 之后按顺序做 (工作流);
这里每做完一道, 都由模型看刚才的作答再决定 (智能体).
停下等作答, 批改, 追问, 记录这些节点和固定的一轮共用 (nodes.py).

    START → plan → decide ─┬─ ask    → wait_answer → grade ─┬─ 漏了要点 → follow_up → wait_answer
                           │                                └─ record → decide
                           ├─ teach  → wait_ack (等 "懂了") → decide
                           └─ finish → summarize → END

分工 (智能体 + 工作流的混合):
    模型决定   出题还是先讲一讲; 考哪个目标, 哪一点, 用什么题型; 给用户看的一句说明
    代码决定   目标练熟了没有 (goal_status), 什么时候收尾 (should_finish),
               模型的决定合不合规则 (check)
进度条上的东西 (目标练熟没有) 由代码算, 不让模型说了算: 和学习报告 "数字由程序算" 同一个原则.
"""

from collections.abc import Sequence
from functools import partial

from langgraph.checkpoint.base import BaseCheckpointSaver
from langgraph.config import get_stream_writer
from langgraph.graph import END, START, StateGraph
from langgraph.graph.state import CompiledStateGraph
from langgraph.types import RetryPolicy, interrupt

from app.core.errors import LearnGenerationError, LLMUnavailableError, NothingToLearnError
from app.core.logs import LogEvent, log_event
from app.modules.learn.graph import nodes
from app.modules.learn.graph.ports import (
    Coach,
    Decision,
    GoalView,
    Grader,
    PassageSource,
    QuestionWriter,
)
from app.modules.learn.graph.progress import PASS_RATE
from app.modules.learn.graph.state import Goal, Passage, Question, Result, RoundState, Scope

MAX_GOALS = 3  # 一轮最多几个目标
MAX_QUESTIONS = 15  # 一轮最多几道题 (讲解卡不算)
MAX_PER_GOAL = 6  # 一个目标最多几道题, 到了还没练熟就 "下次再看"
KNOWN_STREAK = 2  # 连续答对几道算练熟 (同时这一轮在这一节的正确率要到及格线)

# 一个目标在这一轮里的状态
PRACTICING, KNOWN, LATER = "practicing", "known", "later"

# decide 报给页面的进度 (前端按它选文案): 在想下一题 / 上一次的决定用不了, 再想一次 /
# 还是不行, 出一道快速检查兜底 / 目标都练完了, 在收尾
DECIDING, RETRYING, FALLBACK, FINISHING = "deciding", "retrying", "fallback", "finishing"

# decide 遇到暂时的故障 (超时, 限流, 服务商 5xx; 网关都翻译成 LLMUnavailableError) 时整个节点重试一次.
# SDK 自己的重试是紧挨着的几次 (开始收数据前), 这里隔一两秒再来一次, 隔开一个短暂的抖动;
# 只重试这一种: 输出用不了 (LearnGenerationError) decide 里面已经会再问一次, 配置错误重试也没用
DECIDE_RETRY = RetryPolicy(max_attempts=2, initial_interval=1.5, retry_on=LLMUnavailableError)


# ----------------------------------------------------------------------------- 规则 (纯函数)


def attempts_on(section_id: str, results: Sequence[Result]) -> list[Result]:
    return [r for r in results if r["section_id"] == section_id]


def goal_status(goal: Goal, results: Sequence[Result]) -> str:
    """练熟了: 最近连续答对 KNOWN_STREAK 道, 而且这一轮在这一节的正确率到了及格线.

    为什么还要看正确率: 章节的软状态按 "最近一轮的正确率" 算 (progress.py). 错, 错, 对, 对
    虽然最后两道都对, 正确率只有 50%, 软状态会是 "待巩固"; 这时说 "练熟了" 就和目录上的颜色对不上.
    """
    rows = attempts_on(goal["section_id"], results)
    right = sum(r["right"] for r in rows)
    streak = rows[-KNOWN_STREAK:]
    if (
        len(streak) == KNOWN_STREAK
        and all(r["right"] for r in streak)
        and right / len(rows) >= PASS_RATE
    ):
        return KNOWN
    if len(rows) >= MAX_PER_GOAL:
        return LATER
    return PRACTICING


def should_finish(state: RoundState) -> bool:
    """收尾: 没有还在练的目标, 或者题数到了上限, 或者服务层说模型调用快用完了."""
    results = state.get("results", [])
    if state.get("wrap_up") or len(results) >= state["round_length"]:
        return True
    return all(goal_status(g, results) != PRACTICING for g in state.get("goals", []))


def views(state: RoundState) -> list[GoalView]:
    """决策时给模型看的: 每个目标的状态, 这一轮在它上面的作答, 原文, 讲过没有."""
    results = state.get("results", [])
    by_id = {q["id"]: q for q in state.get("questions", [])}
    passages = {p["section_id"]: p for p in state.get("passages", [])}
    taught = {lesson["section_id"] for lesson in state.get("lessons", [])}
    return [
        GoalView(
            goal=g,
            status=goal_status(g, results),
            attempts=[(by_id[r["question_id"]], r) for r in attempts_on(g["section_id"], results)],
            passage=passages[g["section_id"]],
            taught=g["section_id"] in taught,
        )
        for g in state.get("goals", [])
        if g["section_id"] in passages
    ]


def check(decision: Decision, goals: Sequence[GoalView]) -> str | None:
    """模型的决定合不合规则. 合规返回 None, 否则返回原因 (记日志, 重试一次)."""
    target = next((v for v in goals if v.goal["section_id"] == decision.section_id), None)
    if target is None:
        return f"section {decision.section_id!r} is not a goal"
    if target.status != PRACTICING:
        return f"goal {decision.section_id!r} is already {target.status}"
    if decision.action == "ask":
        q = decision.question
        if q is None:
            return "ask without a question"
        if q["section_id"] != decision.section_id:
            return "question is about another section"
        # 闪卡是用户自评 "记得" 就算对: 只给已经答对过一次的目标, 免得只靠自评就练熟
        if q["kind"] == "card" and not any(r["right"] for _, r in target.attempts):
            return "flashcard before any right answer on this goal"
        return None
    if decision.action == "teach":
        if decision.lesson is None:
            return "teach without a lesson"
        if target.taught:
            return "this goal already had a lesson"
        last = [r for _, r in target.attempts][-2:]
        if len(last) < 2 or any(r["right"] for r in last):
            return "teach only after two wrong answers in a row"
        return None
    return f"unknown action {decision.action!r}"


# ----------------------------------------------------------------------------- 节点


async def plan(state: RoundState, *, source: PassageSource) -> dict[str, object]:
    """取每个目标那一节的原文. 文档删了 / 没有原文的目标跳过; 一个都不剩就不能开这一轮."""
    goals: list[Goal] = []
    passages: list[Passage] = []
    for goal in state.get("goals", [])[:MAX_GOALS]:
        scope: Scope = {
            "level": "section",
            "kb_id": state["scope"]["kb_id"],
            "section_id": goal["section_id"],
        }
        try:
            found = await source.passages_for(scope)
        except NothingToLearnError:
            continue
        goals.append(goal)
        passages.append(found[0])
    if not goals:
        raise NothingToLearnError("none of the goals has text to practice")
    return {"goals": goals, "passages": passages, "questions": [], "index": 0}


async def decide(state: RoundState, *, coach: Coach, writer: QuestionWriter) -> dict[str, object]:
    """下一步: 代码先看要不要收尾; 不收尾就问模型 (出题还是讲一讲), 检查它的决定.

    模型的决定不合规则 / 输出用不了: 再问一次; 还不行就由代码兜底,
    对第一个还在练的目标出一道快速检查 (用固定一轮的出题, 一道).
    """
    # 每一步报给正在等的页面 (后台准备时用 astream(stream_mode="custom") 收, 见 rounds/services/prepare.py);
    # 用 ainvoke 跑 (开一轮时) 没人收, 写了也没关系
    report = get_stream_writer()
    if should_finish(state):
        report({"stage": FINISHING})
        return {"action": "finish", "note": None}
    goals = views(state)
    questions = state.get("questions", [])
    remaining = state["round_length"] - len(state.get("results", []))
    qid = f"a{len(questions)}"

    for attempt in range(2):
        report({"stage": DECIDING if attempt == 0 else RETRYING})
        try:
            decision = await coach.decide(goals, remaining, qid, state.get("learner_notes", []))
        except LearnGenerationError as e:
            log_event(LogEvent.LEARN_DECIDE_REJECTED, attempt=attempt, reason=str(e))
            continue
        problem = check(decision, goals)
        if problem is None:
            return _apply(decision, questions)
        log_event(LogEvent.LEARN_DECIDE_REJECTED, attempt=attempt, reason=problem)

    report({"stage": FALLBACK})
    target = next(v for v in goals if v.status == PRACTICING)
    [question] = await writer.write_batch([(target.passage, "quick")])
    question = {**question, "id": qid}
    return _apply(
        Decision(action="ask", section_id=target.goal["section_id"], note="", question=question),
        questions,
    )


def _apply(decision: Decision, questions: list[Question]) -> dict[str, object]:
    note = decision.note or None
    if decision.action == "teach":
        return {
            "action": "teach",
            "note": note,
            "lesson": decision.lesson,
            "lessons": [decision.lesson],
        }
    question = decision.question
    assert question is not None
    # 换一道新题: 和固定一轮的 make_question 一样, 清掉上一道的批改和追问
    return {
        **nodes.fresh(question),
        "action": "ask",
        "note": note,
        "lesson": None,
        "questions": [*questions, question],
    }


def wait_ack(state: RoundState) -> dict[str, object]:
    """讲解卡: 停下来等用户点 "懂了, 继续" (交答案的接口, 带 lesson=true).
    interrupt 前面不能有副作用, 同 wait_answer."""
    interrupt({"index": state.get("index", 0), "lesson": True})
    return {"lesson": None}


def after_decide(state: RoundState) -> str:
    return {"ask": "wait_answer", "teach": "wait_ack"}.get(state.get("action") or "", "summarize")


# ----------------------------------------------------------------------------- 图


def build_adaptive_graph(
    *,
    source: PassageSource,
    writer: QuestionWriter,
    grader: Grader,
    coach: Coach,
    checkpointer: BaseCheckpointSaver[str] | None = None,
) -> CompiledStateGraph[RoundState]:
    graph = StateGraph(RoundState)
    graph.add_node("plan", partial(plan, source=source))
    graph.add_node("decide", partial(decide, coach=coach, writer=writer), retry_policy=DECIDE_RETRY)
    graph.add_node("wait_answer", nodes.wait_answer)
    graph.add_node("wait_ack", wait_ack)
    graph.add_node("grade", partial(nodes.grade, grader=grader))
    graph.add_node("follow_up", partial(nodes.follow_up, grader=grader))
    graph.add_node("record", nodes.record)
    graph.add_node("summarize", nodes.summarize)

    graph.add_edge(START, "plan")
    graph.add_edge("plan", "decide")
    graph.add_conditional_edges("decide", after_decide, ["wait_answer", "wait_ack", "summarize"])
    graph.add_edge("wait_answer", "grade")
    graph.add_conditional_edges("grade", nodes.after_grade, ["follow_up", "record"])
    graph.add_edge("follow_up", "wait_answer")
    graph.add_edge("record", "decide")  # 固定的一轮在这里看题号; 这里每做完一道都回去问模型
    graph.add_edge("wait_ack", "decide")
    graph.add_edge("summarize", END)
    return graph.compile(checkpointer=checkpointer)


def initial_state(
    scope: Scope, goals: list[Goal], notes: list[str] | None = None, follow_up: bool = True
) -> RoundState:
    return {
        "allow_follow_up": follow_up,
        "learner_notes": notes or [],
        "scope": scope,
        "preference": "auto",
        "round_length": MAX_QUESTIONS,
        "mode": "adaptive",
        "goals": goals,
        "results": [],
        "lessons": [],
    }
