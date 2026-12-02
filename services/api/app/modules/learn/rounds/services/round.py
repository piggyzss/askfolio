"""学习的一轮: 开始, 交答案, 读当前状态.

图本身在 app/modules/learn/graph/, 这里管权限, 防重复提交, 出错后怎么接着来.
装配 (建图, 用谁的 key, 记用量) 在 setup.py, 状态 → 返回给前端的形状在 view.py.

一轮跨好几个请求, 靠存档器接起来 (thread_id = 这一轮的 id):

    开一轮    ainvoke(初始状态)              → 写前两道题, 停在第 1 题的 wait_answer;
                                               其余的题在后台写 (rest.py), 轮到第 3 题时取进存档
    交答案    ainvoke(Command(resume=答案))  → 批改 (→ 追问时停回 wait_answer) → 记录 → 停在下一题
    读状态    aget_state                     → 刷新页面, Continue 时用, 不推进图

自适应的一轮 (level=report, 图在 app/modules/learn/graph/adaptive.py, 设计见 docs/ideas/agent/adaptive-tutor.md):
下一题要由模型现想 (约 2-3 秒). 为了交答案仍然秒回, 交答案只跑到批改记录完 (停在 decide 之前),
马上返回批改; 下一步放到后台准备 (prepare.py). 前端读讲解的时候它在跑,
页面订阅推送接口 (GET /learn/rounds/{id}/events, 见 follow): 准备的每一步推过去, 好了推最终状态.
    交答案  ainvoke(Command(resume=答案), interrupt_before=[decide])
            → 批改, 记录, 停在 decide 之前
    后台    ainvoke(None) → decide (模型) → 停在下一题 / 讲解卡 / 结束 (练完生成新报告)
    读状态  停在 decide 之前又没人在准备 (进程重启了, 上次失败了): 认领后在后台再准备一次
    推送    follow: 跟着后台准备一步一步推 (events.py), 好了推一次最终状态
"""

import asyncio
import time
from collections.abc import AsyncIterator
from datetime import UTC, datetime
from typing import Any, cast
from uuid import uuid4

from langgraph.types import Command

from app.core.config import get_settings
from app.core.db import Database
from app.core.errors import (
    NotFoundError,
    NothingToLearnError,
    ReportNotFoundError,
    RoundAnswerConflictError,
    RoundCallLimitError,
    RoundNotFoundError,
)
from app.core.logs import LogEvent, log_event
from app.modules.documents.api import split_section_id
from app.modules.knowledge_bases.api import note_used, require_learnable
from app.modules.learn.graph import adaptive, nodes
from app.modules.learn.graph.graph import initial_state
from app.modules.learn.graph.state import Goal, RoundState, Scope
from app.modules.learn.repositories import answers as learn_answers
from app.modules.learn.repositories import preferences as learn_preferences
from app.modules.learn.repositories import reports as learn_reports
from app.modules.learn.repositories import rounds as learn_rounds
from app.modules.learn.review import service as review
from app.modules.learn.rounds.schemas import (
    LearnAnswer,
    LearnRound,
    LearnRoundCreate,
)
from app.modules.learn.rounds.services import events, rest
from app.modules.learn.rounds.services import view as learn_view
from app.modules.learn.rounds.services.prepare import start_preparing
from app.modules.learn.rounds.services.setup import (
    Graph,
    Idle,
    Learning,
    build_graph,
    config,
    is_adaptive,
    max_calls,
    round_lease,
    round_usage,
)
from app.modules.learn.services import milestones
from app.modules.learner_profile import api as learner_profile
from app.modules.memory import api as memory
from app.modules.settings import api as llm_access


async def start_round(
    db: Database, learning: Learning, owner_id: str, kb_id: str, payload: LearnRoundCreate
) -> LearnRound:
    # 能用这个知识库就能在上面练 (自己的, 或添加了的公共知识库); 练习记录是自己的
    kb = await require_learnable(db, owner_id, kb_id)
    await note_used(db, owner_id, kb)  # 公共库: 切换抽屉里按最近使用排
    scope: Scope = {"level": payload.level, "kb_id": kb_id}
    # 关于你: 身份 + 用途. 用途是知识库主人选的, 练别人的知识库时不用它 (跟着自己的「关于你」走)
    about = await learner_profile.for_prompt(db, owner_id, kb.purpose_for(owner_id))
    adaptive_round = payload.level == "report"
    if adaptive_round:
        # 目标先取好 (报告不存在, 没有可练的): 在扣额度之前就报错
        goals = await _goals_from_report(db, owner_id, kb_id, payload.report_id)
        # 记忆: 关于这个学习者的几条 (以前的薄弱点、偏好), 交给模型决定下一步时参考;
        # 追问开不开看学习设置
        prefs = await learn_preferences.get(db, owner_id)
        notes = await memory.for_prompt(db, owner_id, kb_id)
        if about:  # 关于你放在最前面: 它是用户自己选的, 记忆是模型总结的
            notes = [f"(chosen by the learner) {about}", *notes]
        state = adaptive.initial_state(scope, goals, notes, prefs["follow_up"])
    else:
        if payload.document_id:
            scope["document_id"] = payload.document_id
        if payload.section_id:
            scope["section_id"] = payload.section_id
        if payload.question:
            scope["question"] = payload.question
        # 题型: 请求里带了就用 (旧版 App), 否则用学习设置; 每轮几道题只看学习设置
        prefs = await learn_preferences.get(db, owner_id)
        preference = payload.preference or prefs["preference"]
        state = initial_state(scope, preference, prefs["round_length"], prefs["follow_up"])
        if about:
            state["learner"] = learner_profile.prompt_block(about)

    # 选 key, 扣一轮的额度 (自己的 key 不扣)
    now = datetime.now(UTC)
    lease = await learning.new_lease(db, owner_id, now)
    usage = round_usage(db, owner_id, kb_id, lease, None)  # 索引卡还没建: 调用次数先记在内存里
    graph = build_graph(learning, db, owner_id, learning.tutor(lease.gateway, usage), adaptive_round)

    round_id = uuid4().hex
    try:
        # 跑到第一个 interrupt 停下. 出题失败, 这一轮不记下来
        await graph.ainvoke(state, config(round_id))
    except BaseException:
        # 只有还没调过模型 (没有原文, 配置问题) 才退回额度: 模型已经花了钱的不退,
        # 否则反复让出题失败 (比如文档里写着 "只出 3 道题") 就能一直白调平台的模型
        if usage.calls == 0:
            await llm_access.refund(db, lease)
        raise
    snapshot = await graph.aget_state(config(round_id))
    values = cast(RoundState, snapshot.values)
    passages = values.get("passages", [])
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
        total=view.total,
    )
    if not adaptive_round and len(values.get("questions", [])) < values["round_length"]:
        # 开局只写了前两道: 其余的在后台写 (用户答前两道的时候), 调用次数记在这一轮上
        writer = learning.tutor(lease.gateway, round_usage(db, owner_id, kb_id, lease, round_id))
        rest.start(db, round_id, lambda: nodes.write_rest(values, writer))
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
    adaptive_round = is_adaptive(card)
    limit = max_calls(card)
    if card.get("llm_calls", 0) >= limit:
        raise RoundCallLimitError(f"this round already made {limit} model calls")
    lease = await round_lease(db, learning, owner_id, card)
    usage = round_usage(db, owner_id, kb_id, lease, round_id)
    graph = build_graph(learning, db, owner_id, learning.tutor(lease.gateway, usage), adaptive_round)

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
            saved = await graph.aget_state(config(round_id))
            waiting = learn_view.waiting_step(learn_view.round_view(saved, round_id, kb_id))
        except Exception:
            waiting = step
        await learn_rounds.release(db, round_id, waiting)
        raise
    # 交完答案读一次存档: 补写作答记录和返回给前端的状态都用它
    snapshot = await graph.aget_state(config(round_id))
    await _record_answers(db, cast(dict[str, Any], snapshot.values), card, owner_id, round_id)
    view = learn_view.round_view(snapshot, round_id, kb_id)
    if view.preparing:
        # 自适应: 认领还在手上 (busy), 交给后台去准备下一步, 它跑完再写 waiting
        start_preparing(db, learning, owner_id, round_id)
    else:
        await learn_rounds.advance(db, round_id, learn_view.waiting_step(view), now)
    if view.status == "finished" and get_settings().milestones_on:
        # 里程碑只是锦上添花: 检查出错不影响这一轮的结果
        try:
            view.milestone = await milestones.reached(db, owner_id, kb_id, round_id)
        except Exception as e:
            log_event(LogEvent.LEARN_MILESTONE_FAILED, round=round_id, error=str(e))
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
    # 每道答过的题都变成一张复习卡片, 按这次的对错排第一次复习 (FSRS, learn/review/)
    await review.add_from_round(
        db, owner_id, card["kb_id"], round_id, values["questions"], results[done:], now
    )
    await learn_rounds.set_recorded(db, round_id, len(results))



async def _readable_card(db: Database, owner_id: str, round_id: str) -> dict[str, Any]:
    """这一轮是你的, 而且知识库现在还能读 (可能被删了, 或者从公开改回了私有)."""
    card = await learn_rounds.get_owned(db, owner_id, round_id)
    if card is None:
        raise RoundNotFoundError("round not found")
    try:
        await require_learnable(db, owner_id, card["kb_id"])
    except NotFoundError as e:
        raise RoundNotFoundError("round not found") from e
    return card


async def _conflict(graph: Graph, round_id: str, kb_id: str) -> RoundAnswerConflictError:
    current = learn_view.round_view(await graph.aget_state(config(round_id)), round_id, kb_id)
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
    cfg = config(round_id)
    snapshot = await graph.aget_state(cfg)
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
        await graph.ainvoke(Command(resume=value), cfg, **stop)
    elif snapshot.next == ("grade",):
        await graph.aupdate_state(cfg, {"answer": value}, as_node="wait_answer")
        await graph.ainvoke(None, cfg, **stop)
    else:
        await graph.ainvoke(None, cfg, **stop)


async def get_round(db: Database, learning: Learning, owner_id: str, round_id: str) -> LearnRound:
    card = await _readable_card(db, owner_id, round_id)
    # 只读状态, 不调模型: 图里的出题 / 批改用不到, 给一个碰到就报错的占位
    graph = build_graph(learning, db, owner_id, Idle(), is_adaptive(card))
    view = learn_view.round_view(await graph.aget_state(config(round_id)), round_id, card["kb_id"])
    # 自适应: 停在 decide 之前, 又没人在准备 (上次失败了, 或者进程重启了): 认领到了就在后台再准备
    if view.preparing and await learn_rounds.claim_prepare(db, round_id, datetime.now(UTC)):
        start_preparing(db, learning, owner_id, round_id)
    if view.status == "finished" and get_settings().milestones_on:
        view.milestone = await milestones.for_round(db, owner_id, round_id)
    return view


# 推送接口: 一次连接最多等多久. 到了还没准备好, 就把当前状态 (preparing=true) 发过去结束, 页面重新连
WATCH_SECONDS = 45
# 后台准备不在这个进程里 (在别的实例上, 或者要等失败后的重试时间): 隔多久读一次状态
POLL_SECONDS = 0.5
PING_SECONDS = 15  # 这么久没有事件就发一行注释, 免得代理把连接当成断了


async def follow(
    db: Database, learning: Learning, owner_id: str, round_id: str, view: LearnRound
) -> AsyncIterator[tuple[str, Any]]:
    """推送接口的事件: ("progress", {"stage": …}) 若干个, ("ping", None) 若干个, 最后一个 ("round", 状态).

    view: 路由里先读好的状态 (权限也在那时查过, 出错能正常返回 404). 不在准备 → 直接推它, 结束.
    在准备: 这个进程里有这一轮的后台准备 → 跟着它一步一步推; 没有 → 每半秒读一次状态
    (get_round 读的时候, 没人在准备会认领并在这个进程里开始准备, 下一圈就能一步一步推了).
    """
    deadline = time.monotonic() + WATCH_SECONDS
    quiet_since = time.monotonic()
    while view.preparing and time.monotonic() < deadline:
        run = events.current(round_id)
        if run is not None:
            async for stage in run.follow(deadline):
                yield "progress", {"stage": stage}
            quiet_since = time.monotonic()
        else:
            await asyncio.sleep(POLL_SECONDS)
            if time.monotonic() - quiet_since > PING_SECONDS:
                yield "ping", None
                quiet_since = time.monotonic()
        view = await get_round(db, learning, owner_id, round_id)
    yield "round", view
