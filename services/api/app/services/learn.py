"""学习的一轮: 开始, 交答案, 读当前状态.

图本身在 app/learn/, 这里管权限, 用谁的 key, 防重复提交, 出错后怎么接着来, 和返回给前端的形状.

一轮跨好几个请求, 靠存档器接起来 (thread_id = 这一轮的 id):

    开一轮    ainvoke(初始状态)              → 出题, 停在第 1 题的 wait_answer
    交答案    ainvoke(Command(resume=答案))  → 批改 (→ 追问时停回 wait_answer) → 记录 → 停在下一题
    读状态    aget_state                     → 刷新页面, Continue 时用, 不推进图
"""

from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any, cast
from uuid import uuid4

from langchain_core.runnables import RunnableConfig
from langgraph.checkpoint.base import BaseCheckpointSaver
from langgraph.graph.state import CompiledStateGraph
from langgraph.types import Command, StateSnapshot

from app.config import get_settings
from app.db import Database
from app.errors import (
    NotFoundError,
    RoundAnswerConflictError,
    RoundCallLimitError,
    RoundNotFoundError,
)
from app.learn.graph import build_round_graph, initial_state
from app.learn.ports import PassageSource, Tutor
from app.learn.progress import graded
from app.learn.sources import fill_missing_positions
from app.learn.state import Question, RoundState, Scope
from app.learn.tutor import UsageHook
from app.llm import Completion, GatewayFactory, LLMGateway
from app.models import (
    LearnAnswer,
    LearnFeedback,
    LearnFollowUp,
    LearnQuestion,
    LearnReviewItem,
    LearnRound,
    LearnRoundCreate,
    LearnSource,
    LearnSummary,
)
from app.repositories import learn_answers, learn_rounds
from app.repositories import llm_usage as usage_repo
from app.repositories import user_settings as settings_repo
from app.repositories.sections import split_section_id
from app.services import llm_access
from app.services.knowledge_bases import require_readable

Graph = CompiledStateGraph[RoundState]

# 一轮最多调几次模型: 出题 1 次 + 10 道题各 (批改 2 次 + 追问 1 次) = 31, 留一些给出错重试
MAX_CALLS_PER_ROUND = 40


@dataclass(frozen=True)
class Learning:
    """一轮要用到的外部东西. 路由里组装真的 (app/routers/learn.py), 测试里换成假的."""

    checkpointer: BaseCheckpointSaver[str]
    platform: LLMGateway | None  # 平台的模型 (没配 key 时是 None)
    factory: GatewayFactory  # 用用户自己的 key 建网关
    passages: Callable[[Database, str], PassageSource]  # (db, 谁在练) → 取原文
    tutor: Callable[[LLMGateway, UsageHook], Tutor]
    # 演示模式 (只给开发环境的 e2e 测试用户, 见 app/learn/demo.py): 不调模型, 不扣额度
    demo: bool = False


def _config(round_id: str) -> RunnableConfig:
    return {"configurable": {"thread_id": round_id}}


def _graph(learning: Learning, db: Database, owner_id: str, tutor: Tutor) -> Graph:
    return build_round_graph(
        source=learning.passages(db, owner_id),
        writer=tutor,
        grader=tutor,
        checkpointer=learning.checkpointer,
    )


class _Usage:
    """每次调模型: 记一条用量 (和问答记在同一个集合, 统计真实成本), 数一下这一轮调了几次."""

    def __init__(
        self, db: Database, user_id: str, kb_id: str, lease: llm_access.Lease, round_id: str | None
    ) -> None:
        self.calls = 0
        self._db = db
        self._user_id = user_id
        self._kb_id = kb_id
        self._lease = lease
        self._round_id = round_id

    async def __call__(self, completion: Completion) -> None:
        self.calls += 1
        await usage_repo.record(
            self._db,
            user_id=self._user_id,
            kb_id=self._kb_id,
            source=self._lease.source,
            provider=self._lease.provider,
            model=completion.model,
            input_tokens=completion.input_tokens,
            output_tokens=completion.output_tokens,
            now=datetime.now(UTC),
        )
        if self._round_id is not None:
            await learn_rounds.count_call(self._db, self._round_id)


async def start_round(
    db: Database, learning: Learning, owner_id: str, kb_id: str, payload: LearnRoundCreate
) -> LearnRound:
    # 能读这个知识库就能在上面练 (自己的, 或别人公开的); 练习记录是自己的
    await require_readable(db, owner_id, kb_id)
    scope: Scope = {"level": payload.level, "kb_id": kb_id}
    if payload.document_id:
        scope["document_id"] = payload.document_id
    if payload.section_id:
        scope["section_id"] = payload.section_id
    if payload.question:
        scope["question"] = payload.question

    # 选 key, 扣一轮的额度 (自己的 key 不扣)
    now = datetime.now(UTC)
    if learning.demo:
        lease = _demo_lease(learning)
    else:
        stored = await settings_repo.get(db, owner_id)
        lease = await llm_access.acquire_for_learning(
            db, learning.platform, learning.factory, owner_id, stored, now
        )
    usage = _Usage(db, owner_id, kb_id, lease, None)  # 索引卡还没建: 调用次数先记在内存里
    graph = _graph(learning, db, owner_id, learning.tutor(lease.gateway, usage))

    round_id = uuid4().hex
    try:
        # 跑到第一个 interrupt 停下. 出题失败, 这一轮不记下来
        await graph.ainvoke(initial_state(scope, payload.preference), _config(round_id))
    except BaseException:
        # 只有还没调过模型 (没有原文, 配置问题) 才退回额度: 模型已经花了钱的不退,
        # 否则反复让出题失败 (比如文档里写着 "只出 3 道题") 就能一直白调平台的模型
        if usage.calls == 0:
            await llm_access.refund(db, lease)
        raise
    snapshot = await graph.aget_state(_config(round_id))
    passages = cast(dict[str, Any], snapshot.values).get("passages", [])
    view = await _view(snapshot, round_id, kb_id, db)
    await learn_rounds.create(
        db,
        round_id,
        owner_id=owner_id,
        kb_id=kb_id,
        scope={k: v for k, v in scope.items() if k in ("level", "document_id", "section_id")},
        doc_ids=[split_section_id(p["section_id"])[0] for p in passages],
        llm_source=lease.source,
        llm_calls=usage.calls,
        waiting=_waiting(view),
        now=now,
    )
    return view


async def answer(
    db: Database, learning: Learning, owner_id: str, round_id: str, payload: LearnAnswer
) -> LearnRound:
    card = await _readable_card(db, owner_id, round_id)
    kb_id = card["kb_id"]
    if card.get("llm_calls", 0) >= MAX_CALLS_PER_ROUND:
        raise RoundCallLimitError(f"this round already made {MAX_CALLS_PER_ROUND} model calls")
    if learning.demo:
        lease = _demo_lease(learning)
    else:
        stored = await settings_repo.get(db, owner_id)
        lease = llm_access.lease_for_round(
            card["llm_source"], learning.platform, learning.factory, stored
        )
    usage = _Usage(db, owner_id, kb_id, lease, round_id)
    graph = _graph(learning, db, owner_id, learning.tutor(lease.gateway, usage))

    step = learn_rounds.step_key(payload.index, payload.follow_up)
    now = datetime.now(UTC)
    if not await learn_rounds.claim(db, owner_id, round_id, step, now):
        raise await _conflict(graph, round_id, kb_id)
    try:
        await _resume(graph, round_id, kb_id, payload)
    except BaseException:
        # 图停在哪由存档决定: 按存档算出现在等的那一步写回去 (可能已经往前走了一步),
        # 而不是简单地退回认领的那一步. 读存档也失败时, 才退回认领的那一步
        try:
            saved = await graph.aget_state(_config(round_id))
            waiting = _waiting(await _view(saved, round_id, kb_id))
        except Exception:
            waiting = step
        await learn_rounds.release(db, round_id, waiting)
        raise
    # 交完答案读一次存档: 补写作答记录和返回给前端的状态都用它
    snapshot = await graph.aget_state(_config(round_id))
    await _record_answers(db, cast(dict[str, Any], snapshot.values), card, owner_id, round_id)
    view = await _view(snapshot, round_id, kb_id, db)
    await learn_rounds.advance(db, round_id, _waiting(view), now)
    return view


async def _record_answers(
    db: Database, values: dict[str, Any], card: dict[str, Any], owner_id: str, round_id: str
) -> None:
    """把存档里新增的作答记录补写进 learn_answers (软状态, 答过的题按节查它).

    用索引卡上的 recorded (已经写了几条) 找出新增的: 一次交答案最多新增一条, 追问那一步一条都没有.
    写在 advance 之前: 中途失败时 recorded 没变, 下一次交答案会把这条补上 (按存档算, 不会重复).
    """
    results = values.get("results", [])
    done = card.get("recorded", 0)
    if len(results) <= done:
        return
    by_id = {q["id"]: q for q in values["questions"]}
    now = datetime.now(UTC)
    rows = []
    for r in results[done:]:
        q = by_id[r["question_id"]]
        rows.append(
            {
                "owner_id": owner_id,
                "kb_id": card["kb_id"],
                "doc_id": split_section_id(r["section_id"])[0],
                "section_id": r["section_id"],
                "round_id": round_id,
                "question_id": q["id"],
                "kind": q["kind"],
                "prompt": q["prompt"],
                "right": r["right"],
                "followed_up": r["followed_up"],
                "explanation": q["explanation"],
                "sources": q["sources"],
                "answered_at": now,
            }
        )
    await learn_answers.add_many(db, rows)
    await learn_rounds.set_recorded(db, round_id, len(results))


def _demo_lease(learning: Learning) -> llm_access.Lease:
    """演示模式: 出题批改不调模型, 不扣额度, 也不记用量 (假的网关不会被调用)."""
    s = get_settings()
    return llm_access.Lease(
        cast(LLMGateway, learning.platform), "platform", s.platform_provider, "demo"
    )


async def _readable_card(db: Database, owner_id: str, round_id: str) -> dict[str, Any]:
    """这一轮是你的, 而且知识库现在还能读 (可能被删了, 或者从公开改回了私有)."""
    card = await learn_rounds.get_owned(db, owner_id, round_id)
    if card is None:
        raise RoundNotFoundError("round not found")
    try:
        await require_readable(db, owner_id, card["kb_id"])
    except NotFoundError as e:
        raise RoundNotFoundError("round not found") from e
    return card


async def _conflict(graph: Graph, round_id: str, kb_id: str) -> RoundAnswerConflictError:
    current = await _view(await graph.aget_state(_config(round_id)), round_id, kb_id)
    return RoundAnswerConflictError(
        "not the step being waited on",
        details={
            "index": current.index if current.status == "in_progress" else None,
            "follow_up": current.follow_up is not None,
        },
    )


async def _resume(graph: Graph, round_id: str, kb_id: str, payload: LearnAnswer) -> None:
    """把答案交给图, 跑到下一个 interrupt (或结束).

    先对照存档确认交的就是图正在等的那一步: 索引卡和存档是两处数据, 没有事务,
    认领过期重来时索引卡上的 waiting 不一定准. 对不上就 409, 不把这题的答案用到别的题上.

    正常情况: 图停在 wait_answer → Command(resume=答案).
    上次交答案后中途出错 (比如批改时模型超时), 图停在出错的那个节点, 没有在等 interrupt:
      - 停在 grade: 把这次交的答案当作 wait_answer 的结果写进去, 从 grade 重新跑 (用户可能改了答案)
      - 停在别处 (follow_up, summarize): 答案已经记下了, 从出错的节点接着跑
    """
    config = _config(round_id)
    snapshot = await graph.aget_state(config)
    values = cast(dict[str, Any], snapshot.values)
    if not values:
        raise RoundNotFoundError("round expired")  # 存档过期了, 索引卡还在
    if not snapshot.next or (values.get("index"), bool(values.get("follow_up"))) != (
        payload.index,
        payload.follow_up,
    ):
        raise await _conflict(graph, round_id, kb_id)
    value = payload.answer
    if snapshot.next == ("wait_answer",):
        await graph.ainvoke(Command(resume=value), config)
    elif snapshot.next == ("grade",):
        await graph.aupdate_state(config, {"answer": value}, as_node="wait_answer")
        await graph.ainvoke(None, config)
    else:
        await graph.ainvoke(None, config)


async def get_round(db: Database, learning: Learning, owner_id: str, round_id: str) -> LearnRound:
    card = await _readable_card(db, owner_id, round_id)
    # 只读状态, 不调模型: 图里的出题 / 批改用不到, 给一个碰到就报错的占位
    graph = _graph(learning, db, owner_id, _Idle())
    return await _view(await graph.aget_state(_config(round_id)), round_id, card["kb_id"], db)


class _Idle:
    """只读时的占位: 读状态不会执行任何节点, 真被调到说明代码写错了."""

    async def passages_for(self, scope: Any) -> Any:
        raise RuntimeError("read-only graph")

    async def write_batch(self, plan: Any) -> Any:
        raise RuntimeError("read-only graph")

    async def grade_explanation(self, *args: Any) -> Any:
        raise RuntimeError("read-only graph")

    async def write_follow_up(self, *args: Any) -> Any:
        raise RuntimeError("read-only graph")


# ----------------------------------------------------------------------------- 状态 → 返回形状


def _waiting(view: LearnRound) -> str | None:
    if view.status == "finished":
        return None
    return learn_rounds.step_key(view.index, view.follow_up is not None)


async def _view(
    snapshot: StateSnapshot, round_id: str, kb_id: str, db: Database | None = None
) -> LearnRound:
    """存档的一个快照 → 给前端的这一轮. 调用方读好快照传进来 (同一个请求里不重复读存档).
    db: 传了就给早先存下, 还没有位置的出处补上位置 (出处才能点开文档); 只判断冲突时不用传"""
    values = cast(dict[str, Any], snapshot.values)
    if not values:
        # 索引卡还在, 存档已经过期 (30 天没动)
        raise RoundNotFoundError("round expired")
    finished = not snapshot.next  # 没有下一个要执行的节点 = 走到了 END
    questions: list[Question] = values["questions"]
    if db is not None:
        review = (values.get("summary") or {}).get("review", [])
        shown = [*questions, values.get("current"), *review]
        await fill_missing_positions(db, ((q["section_id"], q["sources"]) for q in shown if q))
    by_id = {q["id"]: q for q in questions}
    results = values.get("results", [])

    feedback = None
    if results:
        last = results[-1]
        q = by_id[last["question_id"]]
        feedback = LearnFeedback(
            question_id=q["id"],
            right=last["right"],
            answer=last["answer"],
            correct_answer=q["answer"],
            explanation=q["explanation"],
            sources=[LearnSource(**s) for s in q["sources"]],
            takeaway=q["takeaway"],
            followed_up=last["followed_up"],
            covered=last.get("covered"),
            missing=last.get("missing"),
        )

    follow_up = None
    if not finished and values.get("follow_up"):
        follow_up = LearnFollowUp(
            question=values["follow_up"],
            covered=values.get("covered") or "",
            missing=values.get("missing") or "",
        )

    summary = None
    if finished and values.get("summary"):
        s = values["summary"]
        # 练一节时一轮的题都出自这一节: 整轮的对错就是这一节的
        section_level = values["scope"]["level"] == "section"
        summary = LearnSummary(
            right=s["right"],
            total=s["total"],
            understood=s["understood"],
            section_state=graded(s["right"], s["total"]) if section_level else None,
            review=[
                LearnReviewItem(
                    question=_question(q),
                    sources=[LearnSource(**src) for src in q["sources"]],
                    takeaway=q["takeaway"],
                )
                for q in s["review"]
            ],
        )

    current = values.get("current")
    return LearnRound(
        id=round_id,
        kb_id=kb_id,
        status="finished" if finished else "in_progress",
        index=values.get("index", 0),
        total=values["round_length"],
        question=_question(current) if current and not finished else None,
        follow_up=follow_up,
        feedback=feedback,
        summary=summary,
    )


def _question(q: Question) -> LearnQuestion:
    """去掉答案, 讲解, 出处: 交答案之前前端看不到. 闪卡例外: 背面和出处随题给 (自评, 没有对错)"""
    card = q["kind"] == "card"
    return LearnQuestion(
        id=q["id"],
        kind=q["kind"],
        section_id=q["section_id"],
        prompt=q["prompt"],
        choices=q["choices"],
        back=str(q["answer"]) if card else None,
        sources=[LearnSource(**s) for s in q["sources"]] if card else [],
    )
