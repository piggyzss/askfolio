"""学习的一轮: 开始, 交答案, 读当前状态.

图本身在 app/learn/, 这里管权限, 用谁的 key, 防重复提交, 出错后怎么接着来.
状态 → 返回给前端的形状在 learn_view.py.

一轮跨好几个请求, 靠存档器接起来 (thread_id = 这一轮的 id):

    开一轮    ainvoke(初始状态)              → 出题, 停在第 1 题的 wait_answer
    交答案    ainvoke(Command(resume=答案))  → 批改 (→ 追问时停回 wait_answer) → 记录 → 停在下一题
    读状态    aget_state                     → 刷新页面, Continue 时用, 不推进图

自适应的一轮 (level=report, 图在 app/learn/adaptive.py, 设计见 docs/ideas/done/adaptive-tutor.md):
下一题要由模型现想 (约 2-3 秒). 为了交答案仍然秒回, 交答案只跑到批改记录完 (停在 decide 之前),
马上返回批改; 下一步放到后台准备 (_prepare). 前端读讲解的时候它在跑,
读状态时 preparing=true 就过一会儿再读.
    交答案  ainvoke(Command(resume=答案), interrupt_before=[decide])
            → 批改, 记录, 停在 decide 之前
    后台    ainvoke(None) → decide (模型) → 停在下一题 / 讲解卡 / 结束 (练完生成新报告)
    读状态  停在 decide 之前又没人在准备 (进程重启了, 上次失败了): 认领后在后台再准备一次
"""

import asyncio
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any, cast
from uuid import uuid4

from langchain_core.runnables import RunnableConfig
from langgraph.checkpoint.base import BaseCheckpointSaver
from langgraph.graph.state import CompiledStateGraph
from langgraph.types import Command

from app.config import get_settings
from app.db import Database
from app.errors import (
    NotFoundError,
    NothingToLearnError,
    ReportNotFoundError,
    RoundAnswerConflictError,
    RoundCallLimitError,
    RoundNotFoundError,
)
from app.learn import adaptive
from app.learn.graph import build_round_graph, initial_state
from app.learn.ports import PassageSource, Tutor
from app.learn.state import Goal, RoundState, Scope
from app.llm import Completion, GatewayFactory, LLMGateway
from app.llm.structured import UsageHook
from app.logs import LogEvent, log_event
from app.models import (
    LearnAnswer,
    LearnRound,
    LearnRoundCreate,
)
from app.repositories import learn_answers, learn_reports, learn_rounds
from app.repositories import llm_usage as usage_repo
from app.repositories import user_settings as settings_repo
from app.repositories.sections import split_section_id
from app.services import learn_report, learn_view, llm_access
from app.services.knowledge_bases import require_readable

Graph = CompiledStateGraph[RoundState]

# 一轮最多调几次模型: 出题 1 次 + 10 道题各 (批改 2 次 + 追问 1 次) = 31, 留一些给出错重试
MAX_CALLS_PER_ROUND = 40
# 自适应的一轮: 每题决策出题 1 次 + 批改追问最多 2 次, 15 道约 45 次
MAX_CALLS_ADAPTIVE = 50
# 离上限还剩这么多次时, 下一次决策直接收尾 (一道 "用自己的话讲" 批改 + 追问还要 2 次)
WRAP_UP_MARGIN = 3

# 后台准备下一步的任务: 留着引用, 不然事件循环只持有弱引用, 任务可能被回收 (asyncio 文档的提醒)
_PREPARING: set[asyncio.Task[None]] = set()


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


def _graph(
    learning: Learning, db: Database, owner_id: str, tutor: Tutor, adaptive_round: bool = False
) -> Graph:
    if adaptive_round:
        return adaptive.build_adaptive_graph(
            source=learning.passages(db, owner_id),
            writer=tutor,
            grader=tutor,
            coach=tutor,
            checkpointer=learning.checkpointer,
        )
    return build_round_graph(
        source=learning.passages(db, owner_id),
        writer=tutor,
        grader=tutor,
        checkpointer=learning.checkpointer,
    )


def _is_adaptive(card: dict[str, Any]) -> bool:
    return card.get("mode") == "adaptive"


def _max_calls(card: dict[str, Any]) -> int:
    return MAX_CALLS_ADAPTIVE if _is_adaptive(card) else MAX_CALLS_PER_ROUND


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
            completion=completion,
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
    adaptive_round = payload.level == "report"
    if adaptive_round:
        # 目标先取好 (报告不存在, 没有可练的): 在扣额度之前就报错
        goals = await _goals_from_report(db, owner_id, kb_id, payload.report_id)
        state = adaptive.initial_state(scope, goals)
    else:
        if payload.document_id:
            scope["document_id"] = payload.document_id
        if payload.section_id:
            scope["section_id"] = payload.section_id
        if payload.question:
            scope["question"] = payload.question
        state = initial_state(scope, payload.preference)

    # 选 key, 扣一轮的额度 (自己的 key 不扣)
    now = datetime.now(UTC)
    if learning.demo:
        lease = _demo_lease(learning)
    else:
        stored = await settings_repo.get(db, owner_id)
        lease = await llm_access.acquire(
            db, learning.platform, learning.factory, owner_id, stored, now, purpose="learn"
        )
    usage = _Usage(db, owner_id, kb_id, lease, None)  # 索引卡还没建: 调用次数先记在内存里
    graph = _graph(learning, db, owner_id, learning.tutor(lease.gateway, usage), adaptive_round)

    round_id = uuid4().hex
    try:
        # 跑到第一个 interrupt 停下. 出题失败, 这一轮不记下来
        await graph.ainvoke(state, _config(round_id))
    except BaseException:
        # 只有还没调过模型 (没有原文, 配置问题) 才退回额度: 模型已经花了钱的不退,
        # 否则反复让出题失败 (比如文档里写着 "只出 3 道题") 就能一直白调平台的模型
        if usage.calls == 0:
            await llm_access.refund(db, lease)
        raise
    snapshot = await graph.aget_state(_config(round_id))
    passages = cast(dict[str, Any], snapshot.values).get("passages", [])
    view = learn_view.round_view(snapshot, round_id, kb_id)
    await learn_rounds.create(
        db,
        round_id,
        owner_id=owner_id,
        kb_id=kb_id,
        scope={k: v for k, v in scope.items() if k in ("level", "document_id", "section_id")},
        doc_ids=[split_section_id(p["section_id"])[0] for p in passages],
        llm_source=lease.source,
        llm_calls=usage.calls,
        waiting=learn_view.waiting_step(view),
        now=now,
        mode="adaptive" if adaptive_round else "fixed",
        locale=payload.locale,
    )
    return view


async def _goals_from_report(
    db: Database, owner_id: str, kb_id: str, report_id: str | None
) -> list[Goal]:
    """自适应的一轮的目标: 那份报告的 "下一步" (先待巩固, 再没做完, 再没练过; 最多 3 个),
    带上报告里这一节最近答错的那道题. 由代码选, 不调模型."""
    doc = await learn_reports.get_owned(db, owner_id, kb_id, report_id or "")
    if doc is None:
        raise ReportNotFoundError("report not found")
    report = doc["report"]
    missed = {w["section_id"]: w.get("missed") for w in report.get("weak", [])}
    goals: list[Goal] = []
    for n in report.get("next", [])[: adaptive.MAX_GOALS]:
        goal: Goal = {
            "section_id": n["section_id"],
            "title": n["title"],
            "document_title": n["doc_title"],
            "state": n["state"],
        }
        if missed.get(n["section_id"]):
            goal["missed"] = missed[n["section_id"]]
        goals.append(goal)
    if not goals:
        raise NothingToLearnError("this report has nothing to practice next")
    return goals


async def answer(
    db: Database, learning: Learning, owner_id: str, round_id: str, payload: LearnAnswer
) -> LearnRound:
    card = await _readable_card(db, owner_id, round_id)
    kb_id = card["kb_id"]
    adaptive_round = _is_adaptive(card)
    limit = _max_calls(card)
    if card.get("llm_calls", 0) >= limit:
        raise RoundCallLimitError(f"this round already made {limit} model calls")
    lease = await _round_lease(db, learning, owner_id, card)
    usage = _Usage(db, owner_id, kb_id, lease, round_id)
    graph = _graph(learning, db, owner_id, learning.tutor(lease.gateway, usage), adaptive_round)

    step = learn_rounds.step_key(payload.index, payload.follow_up, payload.lesson)
    now = datetime.now(UTC)
    if not await learn_rounds.claim(db, owner_id, round_id, step, now):
        raise await _conflict(graph, round_id, kb_id)
    try:
        await _resume(graph, round_id, kb_id, payload, adaptive_round)
    except BaseException:
        # 图停在哪由存档决定: 按存档算出现在等的那一步写回去 (可能已经往前走了一步),
        # 而不是简单地退回认领的那一步. 读存档也失败时, 才退回认领的那一步
        try:
            saved = await graph.aget_state(_config(round_id))
            waiting = learn_view.waiting_step(learn_view.round_view(saved, round_id, kb_id))
        except Exception:
            waiting = step
        await learn_rounds.release(db, round_id, waiting)
        raise
    # 交完答案读一次存档: 补写作答记录和返回给前端的状态都用它
    snapshot = await graph.aget_state(_config(round_id))
    await _record_answers(db, cast(dict[str, Any], snapshot.values), card, owner_id, round_id)
    view = learn_view.round_view(snapshot, round_id, kb_id)
    if view.preparing:
        # 自适应: 认领还在手上 (busy), 交给后台去准备下一步, 它跑完再写 waiting
        _start_preparing(db, learning, owner_id, round_id)
    else:
        await learn_rounds.advance(db, round_id, learn_view.waiting_step(view), now)
    return view


async def _round_lease(
    db: Database, learning: Learning, owner_id: str, card: dict[str, Any]
) -> llm_access.Lease:
    """一轮里开局之后的调用: 用开这一轮时选定的那一方的 key (不再扣额度)."""
    if learning.demo:
        return _demo_lease(learning)
    stored = await settings_repo.get(db, owner_id)
    return llm_access.lease_for_round(
        card["llm_source"], learning.platform, learning.factory, stored
    )


# ------------------------------------------------------------------- 自适应: 后台准备下一步


def _start_preparing(db: Database, learning: Learning, owner_id: str, round_id: str) -> None:
    """调用方已经认领了 (waiting=busy). 不等它: 请求先返回, 任务在同一个事件循环里接着跑."""
    task = asyncio.create_task(_prepare(db, learning, owner_id, round_id))
    _PREPARING.add(task)
    task.add_done_callback(_PREPARING.discard)


async def drain_preparing() -> None:
    """等所有后台准备跑完 (测试用: 交完答案后等下一题准备好)."""
    while _PREPARING:
        await asyncio.gather(*list(_PREPARING), return_exceptions=True)


async def _prepare(db: Database, learning: Learning, owner_id: str, round_id: str) -> None:
    """在后台让图从 decide 接着跑: 模型决定下一步, 停在下一题 / 讲解卡; 练完了就生成新报告.

    失败了 (模型超时, 输出用不了): 记日志, waiting 退回 prep, 隔几秒后下一次读状态会再试.
    调用次数快到上限时, 先在状态里写 wrap_up: decide 不再问模型, 直接收尾.
    """
    try:
        card = await learn_rounds.get_owned(db, owner_id, round_id)
        if card is None:
            return
        kb_id = card["kb_id"]
        lease = await _round_lease(db, learning, owner_id, card)
        usage = _Usage(db, owner_id, kb_id, lease, round_id)
        graph = _graph(learning, db, owner_id, learning.tutor(lease.gateway, usage), True)
        config = _config(round_id)
        if card.get("llm_calls", 0) >= MAX_CALLS_ADAPTIVE - WRAP_UP_MARGIN:
            await graph.aupdate_state(config, {"wrap_up": True})
        await graph.ainvoke(None, config)
        view = learn_view.round_view(await graph.aget_state(config), round_id, kb_id)
        await learn_rounds.advance(db, round_id, learn_view.waiting_step(view), datetime.now(UTC))
        # 先把这一轮标成做完, 再生成报告: 章节的软状态看 "最近一轮做完没有",
        # 顺序反了, 刚练的几节在新报告里全是 "还在学"
        if view.status == "finished":
            await _new_report(db, learning, owner_id, kb_id, card.get("locale", "en"))
    except Exception as e:
        log_event(LogEvent.LEARN_PREPARE_FAILED, round=round_id, error=str(e))
        await learn_rounds.retry_prepare_later(db, round_id, datetime.now(UTC))


async def _new_report(
    db: Database, learning: Learning, owner_id: str, kb_id: str, locale: str
) -> None:
    """自适应的一轮练完: 生成一份新报告 (和手动点 "生成" 一样, 存快照, 和上一份比).
    报告只是锦上添花: 失败了不影响这一轮的收获 (点评失败的情况 generate 自己会处理)."""
    gateway = None if learning.demo else learning.platform
    try:
        await learn_report.generate(db, owner_id, kb_id, locale=locale, gateway=gateway)
    except Exception as e:
        log_event(LogEvent.LEARN_REPORT_FAILED, kb=kb_id, error=str(e))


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
    current = learn_view.round_view(await graph.aget_state(_config(round_id)), round_id, kb_id)
    details: dict[str, Any] = {
        "index": current.index if current.status == "in_progress" else None,
        "follow_up": current.follow_up is not None,
    }
    if current.mode == "adaptive":
        details |= {"lesson": current.lesson is not None, "preparing": current.preparing}
    return RoundAnswerConflictError("not the step being waited on", details=details)


async def _resume(
    graph: Graph, round_id: str, kb_id: str, payload: LearnAnswer, adaptive_round: bool = False
) -> None:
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
    if (
        not snapshot.next
        or snapshot.next == ("decide",)  # 自适应: 下一步还在准备, 没有在等作答
        or values.get("index") != payload.index
        or bool(values.get("follow_up")) != payload.follow_up
        or payload.lesson != (snapshot.next == ("wait_ack",))
    ):
        raise await _conflict(graph, round_id, kb_id)
    value = payload.answer
    # 自适应: 跑到 decide 之前就停 (下一步交给后台), 交答案的请求只花批改的时间
    stop: dict[str, Any] = {"interrupt_before": ["decide"]} if adaptive_round else {}
    if snapshot.next in (("wait_answer",), ("wait_ack",)):
        await graph.ainvoke(Command(resume=value), config, **stop)
    elif snapshot.next == ("grade",):
        await graph.aupdate_state(config, {"answer": value}, as_node="wait_answer")
        await graph.ainvoke(None, config, **stop)
    else:
        await graph.ainvoke(None, config, **stop)


async def get_round(db: Database, learning: Learning, owner_id: str, round_id: str) -> LearnRound:
    card = await _readable_card(db, owner_id, round_id)
    # 只读状态, 不调模型: 图里的出题 / 批改用不到, 给一个碰到就报错的占位
    graph = _graph(learning, db, owner_id, _Idle(), _is_adaptive(card))
    view = learn_view.round_view(await graph.aget_state(_config(round_id)), round_id, card["kb_id"])
    # 自适应: 停在 decide 之前, 又没人在准备 (上次失败了, 或者进程重启了): 认领到了就在后台再准备
    if view.preparing and await learn_rounds.claim_prepare(db, round_id, datetime.now(UTC)):
        _start_preparing(db, learning, owner_id, round_id)
    return view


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

    async def decide(self, *args: Any) -> Any:
        raise RuntimeError("read-only graph")
