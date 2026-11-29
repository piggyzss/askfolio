"""自适应的一轮 (app/modules/learn/graph/adaptive.py, 设计见 docs/ideas/agent/adaptive-tutor.md).

三层:
  规则      goal_status / should_finish / check: 纯函数, 直接测
  图        内存存档器 + 按剧本给决定的 FakeCoach: 出题, 讲一讲, 收尾, 模型给了坏决定时重试和兜底,
            交答案时停在 decide 之前 (后台准备的前提)
  接口      真的 MongoDB: 从报告开一轮, 交答案秒回 + 后台准备下一题, 练完生成新报告
"""

import asyncio
import json
from collections.abc import Callable
from datetime import UTC, datetime
from typing import Any

import pytest
from app.core.errors import LearnGenerationError, LLMUnavailableError, NothingToLearnError
from app.main import app
from app.modules.learn.graph import adaptive
from app.modules.learn.graph.adaptive import (
    KNOWN,
    LATER,
    PRACTICING,
    build_adaptive_graph,
    goal_status,
)
from app.modules.learn.graph.ports import Decision, GoalView
from app.modules.learn.graph.state import Goal, Passage, Question, Result, Scope
from app.modules.learn.rounds.router import get_learning
from app.modules.learn.rounds.services import prepare as round_prepare
from app.modules.learn.rounds.services.setup import Learning
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.types import Command
from tests.conftest import ALICE, BOB, as_user, make_kb
from tests.learn_fakes import PLATFORM, FakeGrader, FakeTutor, FakeWriter, open_saver, passage

SCOPE: Scope = {"level": "report", "kb_id": "kb1"}


def goal(section_id: str) -> Goal:
    return {
        "section_id": section_id,
        "title": f"Section {section_id}",
        "document_title": "React handbook",
        "state": "review",
    }


def result(section_id: str, right: bool, qid: str = "q") -> Result:
    return {
        "question_id": qid,
        "section_id": section_id,
        "right": right,
        "answer": "x",
        "followed_up": False,
        "covered": None,
        "missing": None,
    }


def question(qid: str, section_id: str, kind: str = "choice") -> Question:
    return {
        "id": qid,
        "kind": kind,  # type: ignore[typeddict-item]
        "section_id": section_id,
        "prompt": f"Question {qid} about {section_id}",
        "choices": ["A", "B", "C"] if kind == "choice" else None,
        "answer": 1 if kind == "choice" else "point A",
        "explanation": "Because [1].",
        "sources": [{"name": "handbook.md", "before": "", "highlight": "x", "after": ""}],
        "takeaway": "Takeaway",
    }


# ----------------------------------------------------------------------------- 规则


def statuses(*answers: bool) -> str:
    return goal_status(goal("s1"), [result("s1", a) for a in answers])


def test_two_right_in_a_row_with_a_passing_rate_is_known() -> None:
    assert statuses(True, True) == KNOWN
    assert statuses(False, True, True) == KNOWN  # 2/3 = 67%
    # 错错对对: 最后两道对, 但正确率 50%, 软状态会是 "待巩固": 不能说练熟了
    assert statuses(False, False, True, True) == PRACTICING
    assert statuses(False, False, True, True, True) == KNOWN  # 3/5 = 60%
    assert statuses(True) == PRACTICING
    assert statuses(True, False) == PRACTICING


def test_a_goal_gives_up_after_the_per_goal_limit() -> None:
    assert statuses(*[False] * (adaptive.MAX_PER_GOAL - 1)) == PRACTICING
    assert statuses(*[False] * adaptive.MAX_PER_GOAL) == LATER


def view(section_id: str, answers: list[bool], *, taught: bool = False, status: str = PRACTICING):
    return GoalView(
        goal=goal(section_id),
        status=status,
        attempts=[
            (question(f"q{i}", section_id), result(section_id, a)) for i, a in enumerate(answers)
        ],
        passage=passage(section_id),
        taught=taught,
    )


def ask(section_id: str, kind: str = "choice") -> Decision:
    return Decision("ask", section_id, "note", question=question("a0", section_id, kind))


def teach(section_id: str) -> Decision:
    lesson = {"section_id": section_id, "text": "Here is the idea [1].", "sources": []}
    return Decision("teach", section_id, "note", lesson=lesson)  # type: ignore[arg-type]


def test_check_rejects_decisions_that_break_the_rules() -> None:
    goals = [view("s1", [False, False]), view("s2", [True, True], status=KNOWN)]
    assert adaptive.check(ask("s1"), goals) is None
    assert adaptive.check(teach("s1"), goals) is None
    assert "not a goal" in (adaptive.check(ask("s9"), goals) or "")
    assert "already known" in (adaptive.check(ask("s2"), goals) or "")
    # 闪卡要先答对过一次
    assert "flashcard" in (adaptive.check(ask("s1", "card"), goals) or "")
    # 讲一讲: 只在连错两次之后, 每个目标一次
    assert "two wrong" in (adaptive.check(teach("s1"), [view("s1", [False, True])]) or "")
    assert "already had" in (
        adaptive.check(teach("s1"), [view("s1", [False, False], taught=True)]) or ""
    )


# ----------------------------------------------------------------------------- 图


class SectionSource:
    """按 scope 里的 section_id 给那一节的原文 (自适应的 plan 按目标一节一节取)."""

    def __init__(self, missing: set[str] | None = None) -> None:
        self.missing = missing or set()

    async def passages_for(self, scope: Scope) -> list[Passage]:
        sid = scope.get("section_id") or ""
        if sid in self.missing:
            raise NothingToLearnError("deleted")
        return [passage(sid)]


Script = Callable[[list[GoalView], int, str], Decision]


class FakeCoach:
    """按剧本给决定. 剧本里每一项是一个函数 (看得到目标和 question_id), 或者一个异常 (模拟输出用不了).
    剧本用完了: 对第一个还在练的目标出一道选择题."""

    def __init__(self, script: list[Script | Exception] | None = None) -> None:
        self.script = list(script or [])
        self.calls: list[list[GoalView]] = []

    async def decide(self, goals, remaining, question_id, notes=()) -> Decision:
        self.calls.append(list(goals))
        step = self.script.pop(0) if self.script else None
        if isinstance(step, Exception):
            raise step
        if step is not None:
            return step(goals, remaining, question_id)
        target = next(v for v in goals if v.status == PRACTICING)
        sid = target.goal["section_id"]
        return Decision("ask", sid, f"Practicing {sid}", question=question(question_id, sid))


def asking(section_id: str, kind: str = "choice") -> Script:
    return lambda goals, remaining, qid: Decision(
        "ask", section_id, f"ask {section_id}", question=question(qid, section_id, kind)
    )


def teaching(section_id: str) -> Script:
    return lambda goals, remaining, qid: teach(section_id)


def build(coach: FakeCoach, writer: FakeWriter | None = None, source: Any = None):
    return build_adaptive_graph(
        source=source or SectionSource(),
        writer=writer or FakeWriter(),
        grader=FakeGrader(),
        coach=coach,
        checkpointer=InMemorySaver(),
    )


CONFIG: Any = {"configurable": {"thread_id": "r1"}}
RIGHT, WRONG = "1", "0"  # 假题的选择题: 正确答案是下标 1


async def start(graph, goals: list[Goal] | None = None, **extra) -> Any:
    state = adaptive.initial_state(SCOPE, goals or [goal("s1"), goal("s2")]) | extra
    await graph.ainvoke(state, CONFIG)
    return await graph.aget_state(CONFIG)


async def reply(graph, value: str) -> Any:
    await graph.ainvoke(Command(resume=value), CONFIG)
    return await graph.aget_state(CONFIG)


async def test_the_model_picks_each_step_until_every_goal_is_known() -> None:
    coach = FakeCoach([asking("s2"), asking("s2"), asking("s1"), asking("s1")])
    graph = build(coach)
    snap = await start(graph)
    assert snap.next == ("wait_answer",)
    assert snap.values["current"]["section_id"] == "s2"  # 模型先选了 s2, 不是按顺序
    assert snap.values["note"] == "ask s2"

    for value in [RIGHT, RIGHT, RIGHT]:
        snap = await reply(graph, value)
    # s2 连对两道练熟了: 第 3 次决策时, 模型只看到还在练的 s1 (给模型的目标带着状态)
    assert [v.status for v in coach.calls[2]] == [PRACTICING, KNOWN]
    snap = await reply(graph, RIGHT)
    assert not snap.next  # 两个目标都练熟了: 代码收尾, 不再问模型
    assert len(coach.calls) == 4
    summary = snap.values["summary"]
    assert (summary["right"], summary["total"]) == (4, 4)
    assert [q["id"] for q in snap.values["questions"]] == ["a0", "a1", "a2", "a3"]


async def test_two_wrong_answers_can_lead_to_a_lesson() -> None:
    coach = FakeCoach([asking("s1"), asking("s1"), teaching("s1"), asking("s1")])
    graph = build(coach)
    await start(graph, [goal("s1")])
    await reply(graph, WRONG)
    snap = await reply(graph, WRONG)
    assert snap.next == ("wait_ack",)  # 停下等用户读完讲解卡
    assert snap.values["lesson"]["text"] == "Here is the idea [1]."
    assert snap.values["index"] == 2  # 讲解卡不算题

    snap = await reply(graph, "ok")
    assert snap.next == ("wait_answer",)
    assert snap.values["lesson"] is None
    assert len(snap.values["lessons"]) == 1
    assert snap.values["current"]["id"] == "a2"


async def test_a_bad_decision_is_asked_again_then_falls_back_to_a_plain_question() -> None:
    # 第一次: 闪卡 (还没答对过, 不合规则) → 再问一次: 输出用不了 → 代码兜底出一道选择题
    coach = FakeCoach([asking("s1", "card"), LearnGenerationError("not JSON")])
    writer = FakeWriter()
    graph = build(coach, writer)
    snap = await start(graph, [goal("s1")])
    assert len(coach.calls) == 2
    assert [mode for _, mode in writer.plans[0]] == ["quick"]
    current = snap.values["current"]
    assert (current["id"], current["kind"], current["section_id"]) == ("a0", "choice", "s1")
    assert snap.values["note"] is None  # 兜底的题没有决策说明


async def test_the_round_stops_at_the_question_limit() -> None:
    graph = build(FakeCoach())
    snap = await start(graph, [goal("s1")])
    snap = await graph.aupdate_state(CONFIG, {"round_length": 2})
    for value in [WRONG, WRONG]:
        snap = await reply(graph, value)
    assert not snap.next
    assert snap.values["summary"]["total"] == 2


async def test_goals_without_text_are_skipped() -> None:
    graph = build(FakeCoach(), source=SectionSource(missing={"s1"}))
    snap = await start(graph)
    assert [g["section_id"] for g in snap.values["goals"]] == ["s2"]
    with pytest.raises(NothingToLearnError):
        await build(FakeCoach(), source=SectionSource(missing={"s1", "s2"})).ainvoke(
            adaptive.initial_state(SCOPE, [goal("s1"), goal("s2")]),
            {"configurable": {"thread_id": "r2"}},
        )


async def test_answering_stops_before_the_next_decision() -> None:
    """交答案时停在 decide 之前 (服务层把下一步放到后台); 接着跑才问模型."""
    coach = FakeCoach()
    graph = build(coach)
    await start(graph, [goal("s1")])
    await graph.ainvoke(Command(resume=WRONG), CONFIG, interrupt_before=["decide"])
    snap = await graph.aget_state(CONFIG)
    assert snap.next == ("decide",)
    assert len(snap.values["results"]) == 1  # 批改和记录已经做了
    assert len(coach.calls) == 1  # 下一步还没问模型

    # 调用次数快到上限: 服务层写 wrap_up, 接着跑时直接收尾
    await graph.aupdate_state(CONFIG, {"wrap_up": True})
    await graph.ainvoke(None, CONFIG)
    snap = await graph.aget_state(CONFIG)
    assert not snap.next
    assert len(coach.calls) == 1


# ----------------------------------------------------------------------------- 接口


class CoachingTutor(FakeTutor):
    def __init__(self, writer, grader, coach, on_usage=None) -> None:
        super().__init__(writer, grader, on_usage)
        self.coach = coach

    async def decide(self, *args):
        await self._called()
        return await self.coach.decide(*args)


@pytest.fixture
async def learn(client):
    deps: dict[str, Any] = {"coach": FakeCoach(), "saver": open_saver()}

    def learning() -> Learning:
        return Learning(
            checkpointer=deps["saver"],
            platform=PLATFORM,
            factory=lambda *args: PLATFORM,
            passages=lambda db, owner_id: SectionSource(),
            tutor=lambda gateway, on_usage: CoachingTutor(
                FakeWriter(), FakeGrader(), deps["coach"], on_usage
            ),
        )

    app.dependency_overrides[get_learning] = learning
    yield deps
    await round_prepare.drain_preparing()  # 后台准备跑完再关存档器
    app.dependency_overrides.pop(get_learning, None)
    deps["saver"].client.close()


async def save_report(db, kb_id: str, sections: list[str]) -> str:
    item = lambda sid: {  # noqa: E731
        "doc_id": "doc1",
        "doc_title": "React handbook",
        "section_id": sid,
        "title": f"Section {sid}",
        "state": "review",
    }
    report = {
        "practiced": 1,  # 新报告要和这一份比
        "known": 0,
        "weak": [{**item(sections[0]), "missed": "What does the hook return?"}] if sections else [],
        "next": [item(s) for s in sections],
    }
    doc = {"owner_id": ALICE, "kb_id": kb_id, "created_at": datetime.now(UTC), "report": report}
    return str((await db.learn_reports.insert_one(doc)).inserted_id)


async def start_from_report(client, kb_id: str, report_id: str):
    return await client.post(
        f"/knowledge-bases/{kb_id}/learn/rounds",
        json={"level": "report", "report_id": report_id},
        headers=as_user(ALICE),
    )


async def answer(client, round_id: str, index: int, value: str, *, lesson: bool = False):
    return await client.post(
        f"/learn/rounds/{round_id}/answer",
        json={"index": index, "answer": value, "lesson": lesson},
        headers=as_user(ALICE),
    )


async def current(client, round_id: str) -> dict[str, Any]:
    return (await client.get(f"/learn/rounds/{round_id}", headers=as_user(ALICE))).json()["data"]


async def test_an_adaptive_round_from_a_report(client, db, learn) -> None:
    kb_id = await make_kb(client)
    report_id = await save_report(db, kb_id, ["doc1:0", "doc1:1"])
    r = await start_from_report(client, kb_id, report_id)
    assert r.status_code == 201
    first = r.json()["data"]
    assert (first["mode"], first["preparing"]) == ("adaptive", False)
    assert [(g["section_id"], g["status"]) for g in first["goals"]] == [
        ("doc1:0", "practicing"),
        ("doc1:1", "practicing"),
    ]
    assert first["goals"][0]["missed"] == "What does the hook return?"
    assert first["note"] == "Practicing doc1:0"
    assert first["question"]["id"] == "a0"
    card = await db.learn_rounds.find_one({"_id": first["id"]})
    assert (card["mode"], card["scope"], card["waiting"]) == ("adaptive", {"level": "report"}, "0")

    # 交答案: 马上返回批改, 下一题还在后台准备
    view = (await answer(client, first["id"], 0, "1")).json()["data"]
    assert view["feedback"]["right"] is True
    assert (view["preparing"], view["question"], view["note"]) == (True, None, None)
    # 准备好之前不能交下一题
    # (后台任务和这个请求在同一个事件循环里交替跑, 409 时它可能已经准备好了: 只断言被拒)
    assert (await answer(client, first["id"], 1, "1")).status_code == 409

    await round_prepare.drain_preparing()
    view = await current(client, first["id"])
    assert (view["preparing"], view["index"], view["question"]["id"]) == (False, 1, "a1")
    assert (await db.learn_rounds.find_one({"_id": first["id"]}))["waiting"] == "1"

    # 都答对: 两个目标各两道, 练完自动生成新报告
    for i in range(1, 4):
        assert (await answer(client, first["id"], i, "1")).status_code == 200
        await round_prepare.drain_preparing()
    done = await current(client, first["id"])
    assert done["status"] == "finished"
    assert [g["status"] for g in done["goals"]] == ["known", "known"]
    assert [g["attempts"] for g in done["goals"]] == [[True, True], [True, True]]
    # 收获: 同一个目标的收获一句话只列一次
    assert done["summary"]["understood"] == ["Takeaway"]
    assert done["summary"]["review"] == []
    assert await db.learn_reports.count_documents({"kb_id": kb_id}) == 2
    # 新报告生成时这一轮已经标成做完: 刚练的节按做完算, 不是 "还在学"
    latest = await db.learn_reports.find_one({"kb_id": kb_id}, sort=[("created_at", -1)])
    assert latest["report"]["counts"]["learning"] == 0
    assert await db.learn_answers.count_documents({"round_id": first["id"]}) == 4


async def test_a_lesson_is_acknowledged_through_the_answer_endpoint(client, db, learn) -> None:
    learn["coach"] = FakeCoach([asking("doc1:0"), asking("doc1:0"), teaching("doc1:0")])
    kb_id = await make_kb(client)
    round_id = (
        await start_from_report(client, kb_id, await save_report(db, kb_id, ["doc1:0"]))
    ).json()["data"]["id"]
    for i in range(2):
        await answer(client, round_id, i, "0")
        await round_prepare.drain_preparing()
    view = await current(client, round_id)
    assert view["lesson"]["text"] == "Here is the idea [1]."
    assert view["question"] is None
    assert (await db.learn_rounds.find_one({"_id": round_id}))["waiting"] == "2t"
    # 当成作答交 (没带 lesson=true) 会被拒
    assert (await answer(client, round_id, 2, "1")).status_code == 409
    assert (await answer(client, round_id, 2, "ok", lesson=True)).status_code == 200
    await round_prepare.drain_preparing()
    assert (await current(client, round_id))["question"]["id"] == "a2"


async def test_a_failed_preparation_is_retried_by_reading_the_round(client, db, learn) -> None:
    learn["coach"] = FakeCoach([asking("doc1:0"), RuntimeError("model down")])
    kb_id = await make_kb(client)
    round_id = (
        await start_from_report(client, kb_id, await save_report(db, kb_id, ["doc1:0"]))
    ).json()["data"]["id"]
    await answer(client, round_id, 0, "0")
    await round_prepare.drain_preparing()
    card = await db.learn_rounds.find_one({"_id": round_id})
    assert card["waiting"] == "prep"  # 失败了: 等下一次读状态再试
    # 还没到重试时间: 读状态不会马上再调模型
    assert (await current(client, round_id))["preparing"] is True
    await round_prepare.drain_preparing()
    assert len(learn["coach"].calls) == 2
    await db.learn_rounds.update_one(
        {"_id": round_id}, {"$set": {"retry_at": datetime(2000, 1, 1)}}
    )
    await current(client, round_id)  # 过了重试时间: 认领, 在后台再准备
    await round_prepare.drain_preparing()
    assert (await current(client, round_id))["question"]["id"] == "a1"


async def test_a_report_that_is_not_yours_or_has_nothing_next(client, db, learn) -> None:
    kb_id = await make_kb(client)
    assert (await start_from_report(client, kb_id, "nope")).status_code == 404
    empty = await save_report(db, kb_id, [])
    assert (await start_from_report(client, kb_id, empty)).status_code == 409
    # 都没扣额度: 目标在扣额度之前就取好了
    assert await db.llm_quota.count_documents({}) == 0


# ----------------------------------------------------------------------------- 进度推送, 节点重试


async def test_decide_reports_each_stage_to_a_custom_stream() -> None:
    # 第一次决定用不了 → 再问一次 (retrying) → 还不行 → 出一道快速检查兜底 (fallback)
    coach = FakeCoach([LearnGenerationError("bad"), LearnGenerationError("bad again")])
    graph = build(coach)
    state = adaptive.initial_state(SCOPE, [goal("s1")])
    stages = [c["stage"] async for c in graph.astream(state, CONFIG, stream_mode="custom")]
    assert stages == [adaptive.DECIDING, adaptive.RETRYING, adaptive.FALLBACK]


async def test_a_passing_outage_in_decide_is_retried_by_the_node_retry_policy(monkeypatch) -> None:
    fast = adaptive.DECIDE_RETRY._replace(initial_interval=0.01, jitter=False)
    monkeypatch.setattr(adaptive, "DECIDE_RETRY", fast)
    coach = FakeCoach([LLMUnavailableError("503 overloaded")])  # 第一次服务商过载, 第二次正常
    graph = build(coach)
    snap = await start(graph, [goal("s1")])
    assert snap.next == ("wait_answer",)  # 整个节点重试了一次, 没有让开局失败
    assert len(coach.calls) == 2


class SlowCoach(FakeCoach):
    """想得慢一点: 推送接口连上来的时候, 后台准备还在跑"""

    async def decide(self, goals, remaining, question_id, notes=()) -> Decision:
        await asyncio.sleep(0.2)
        return await super().decide(goals, remaining, question_id, notes)


def sse_events(body: str) -> list[tuple[str, Any]]:
    out = []
    for block in body.strip().split("\n\n"):
        lines = [ln for ln in block.split("\n") if not ln.startswith(":")]
        if not lines:
            continue
        event = lines[0].removeprefix("event: ")
        out.append((event, json.loads(lines[1].removeprefix("data: "))))
    return out


async def test_the_events_stream_pushes_progress_then_the_prepared_round(client, db, learn) -> None:
    learn["coach"] = SlowCoach()
    kb_id = await make_kb(client)
    first = (
        await start_from_report(client, kb_id, await save_report(db, kb_id, ["doc1:0", "doc1:1"]))
    ).json()["data"]
    assert (await answer(client, first["id"], 0, "1")).json()["data"]["preparing"] is True

    r = await client.get(f"/learn/rounds/{first['id']}/events", headers=as_user(ALICE))
    assert r.status_code == 200
    assert r.headers["content-type"].startswith("text/event-stream")
    events = sse_events(r.text)
    assert ("progress", {"stage": "deciding"}) in events
    kind, view = events[-1]
    assert kind == "round"
    assert (view["preparing"], view["index"], view["question"]["id"]) == (False, 1, "a1")


async def test_the_events_stream_answers_at_once_when_nothing_is_being_prepared(
    client, db, learn
) -> None:
    kb_id = await make_kb(client)
    first = (
        await start_from_report(client, kb_id, await save_report(db, kb_id, ["doc1:0"]))
    ).json()["data"]
    r = await client.get(f"/learn/rounds/{first['id']}/events", headers=as_user(ALICE))
    assert [kind for kind, _ in sse_events(r.text)] == ["round"]
    # 别人的一轮: 流开始之前就 404
    assert (await client.get(f"/learn/rounds/{first['id']}/events", headers=as_user(BOB))).status_code == 404


async def test_the_events_stream_restarts_a_failed_preparation_when_it_is_due(
    client, db, learn
) -> None:
    learn["coach"] = FakeCoach([asking("doc1:0"), RuntimeError("model down")])
    kb_id = await make_kb(client)
    round_id = (
        await start_from_report(client, kb_id, await save_report(db, kb_id, ["doc1:0"]))
    ).json()["data"]["id"]
    await answer(client, round_id, 0, "0")
    await round_prepare.drain_preparing()
    await db.learn_rounds.update_one({"_id": round_id}, {"$set": {"retry_at": datetime(2000, 1, 1)}})
    # 推送接口自己认领、在这个进程里重新准备, 跟着推
    events = sse_events(
        (await client.get(f"/learn/rounds/{round_id}/events", headers=as_user(ALICE))).text
    )
    assert events[-1][1]["question"]["id"] == "a1"
