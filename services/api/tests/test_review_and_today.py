"""间隔重复复习 + 每日后台 Agent (docs/ideas/agent/learner-agent.md 第 3 项).

卡片用 add_from_round 直接生成 (不跑一轮学习: 那条路在 test_learn_api.py 里测过).
"""

import asyncio
import json
from datetime import UTC, datetime, timedelta

from app.modules.agenda import service as agenda
from app.modules.learn.review import schedule
from app.modules.learn.review import service as review
from app.modules.memory import repository as memories
from tests.conftest import ALICE, BOB, FakeLLM, as_user, make_kb

NOW = datetime(2026, 11, 25, 9, 0, tzinfo=UTC)


def question(qid: str, kind: str = "choice") -> dict:
    return {
        "id": qid,
        "kind": kind,
        "section_id": "doc1:0",
        "prompt": f"Prompt {qid}",
        "choices": ["a", "b", "c"] if kind == "choice" else None,
        "answer": 1 if kind == "choice" else "key point",
        "explanation": "because",
        "sources": [],
        "takeaway": "",
    }


def result(qid: str, right: bool) -> dict:
    return {"question_id": qid, "section_id": "doc1:0", "right": right, "followed_up": False}


async def cards(db, kb: str, *pairs: tuple[str, bool, str], at: datetime = NOW) -> None:
    await review.add_from_round(
        db,
        ALICE,
        kb,
        "r1",
        [question(q, kind) for q, _, kind in pairs],
        [result(q, right) for q, right, _ in pairs],
        at,
    )


# ----------------------------------------------------------------------------- FSRS


def test_first_schedule_follows_the_answer() -> None:
    assert schedule.rating_for(False, False) == "again"
    assert schedule.rating_for(True, True) == "hard"
    wrong = schedule.due_of(schedule.first("again", NOW)) - NOW
    right = schedule.due_of(schedule.first("good", NOW)) - NOW
    assert wrong < right <= timedelta(minutes=10)
    # 答对以后每次再答对, 间隔越拉越长
    state, at, gaps = schedule.first("good", NOW), NOW, []
    for _ in range(3):
        at = schedule.due_of(state)
        state = schedule.review(state, "good", at)
        gaps.append(schedule.due_of(state) - at)
    assert gaps[0] < gaps[1] < gaps[2]


# ----------------------------------------------------------------------------- 复习


async def test_due_cards_and_reviewing_them(client, db) -> None:
    kb = await make_kb(client)
    past = datetime.now(UTC) - timedelta(hours=1)  # 一小时前答的: 现在已经到期
    await cards(db, kb, ("q1", True, "choice"), ("q2", False, "card"), at=past)
    await cards(db, kb, ("q3", True, "choice"), at=datetime.now(UTC))  # 刚答的: 还没到期
    r = await client.get(f"/knowledge-bases/{kb}/review", headers=as_user(ALICE))
    deck = r.json()["data"]
    assert deck["due_total"] == 2
    by_prompt = {c["prompt"]: c for c in deck["cards"]}
    assert set(by_prompt) == {"Prompt q1", "Prompt q2"}

    # 选择题: 按选的对不对评分 (传来的 rating 不看)
    q1 = by_prompt["Prompt q1"]["id"]
    out = (
        await client.post(
            f"/review/cards/{q1}", json={"choice": 0, "rating": "easy"}, headers=as_user(ALICE)
        )
    ).json()["data"]
    assert out["right"] is False and out["rating"] == "again"
    # 闪卡: 用户自己评
    q2 = by_prompt["Prompt q2"]["id"]
    out = (
        await client.post(f"/review/cards/{q2}", json={"rating": "easy"}, headers=as_user(ALICE))
    ).json()["data"]
    assert out["right"] is None and out["rating"] == "easy"
    assert datetime.fromisoformat(out["next_due"]) > datetime.now(UTC) + timedelta(hours=23)  # 很简单: 至少隔一天
    row = await db.review_cards.find_one({"question_id": "q2"})
    assert row["reps"] == 2 and row["last_rating"] == "easy"


async def test_cards_are_private_and_retries_do_not_duplicate(client, db) -> None:
    kb = await make_kb(client)
    await cards(db, kb, ("q1", True, "choice"))
    await cards(db, kb, ("q1", True, "choice"))  # 中途失败后重试: 同一道题不会多一张
    assert await db.review_cards.count_documents({}) == 1
    card = await db.review_cards.find_one({})
    r = await client.post(
        f"/review/cards/{card['_id']}", json={"rating": "good"}, headers=as_user(BOB)
    )
    assert r.status_code == 404
    assert (
        await client.get(f"/knowledge-bases/{kb}/review", headers=as_user(BOB))
    ).status_code == 404


async def test_deleting_the_kb_deletes_its_cards(client, db) -> None:
    kb = await make_kb(client)
    await cards(db, kb, ("q1", True, "choice"))
    await client.delete(f"/knowledge-bases/{kb}", headers=as_user(ALICE))
    assert await db.review_cards.count_documents({}) == 0
    assert await db.review_logs.count_documents({}) == 0  # 复习记录跟着卡片一起删


# ----------------------------------------------------------------------------- 复习记录


async def test_first_schedule_from_a_round_writes_one_log_even_when_retried(client, db) -> None:
    kb = await make_kb(client)
    await cards(db, kb, ("q1", False, "choice"), ("q2", True, "card"))
    await cards(db, kb, ("q1", False, "choice"))  # 重试: 卡片没多, 记录也不多
    assert await db.review_logs.count_documents({}) == 2
    q1 = await db.review_cards.find_one({"question_id": "q1"})
    log = await db.review_logs.find_one({"card_id": str(q1["_id"])})
    assert log["owner_id"] == ALICE and log["kb_id"] == kb and log["doc_id"] == "doc1"
    assert log["rating"] == "again"  # 一轮里答错了
    assert log["elapsed_days"] is None  # 第一次: 之前没复习过
    assert log["state_before"] == {"state": 1, "step": 0, "stability": None, "difficulty": None}
    assert log["reviewed_at"].replace(tzinfo=UTC) == NOW


async def test_a_review_appends_a_log_with_the_state_before_it(client, db) -> None:
    kb = await make_kb(client)
    two_days_ago = datetime.now(UTC) - timedelta(days=2)
    await cards(db, kb, ("q1", True, "card"), at=two_days_ago)
    card = await db.review_cards.find_one({})
    before = card["fsrs"]

    r = await client.post(
        f"/review/cards/{card['_id']}", json={"rating": "hard"}, headers=as_user(ALICE)
    )
    assert r.status_code == 200
    rows = (
        await db.review_logs.find({"card_id": str(card["_id"])})
        .sort("reviewed_at", 1)
        .to_list(None)
    )
    assert [row["rating"] for row in rows] == ["good", "hard"]  # 第一次在一轮里, 第二次在复习页
    log = rows[1]
    assert log["state_before"] == {
        "state": before["state"],
        "step": before["step"],
        "stability": before["stability"],
        "difficulty": before["difficulty"],
    }
    assert 1.99 < log["elapsed_days"] < 2.01  # 距上次 (两天前在一轮里答的) 两天
    # 卡片本身照旧只存最新状态
    assert (await db.review_cards.find_one({}))["last_rating"] == "hard"


def test_elapsed_days_is_none_for_a_new_card() -> None:
    assert schedule.elapsed_days(schedule.new(NOW), NOW) is None
    later = NOW + timedelta(hours=36)
    assert schedule.elapsed_days(schedule.first("good", NOW), later) == 1.5


# ----------------------------------------------------------------------------- 每日后台 Agent


class AgendaLLM(FakeLLM):
    """记忆整理回「没有变化」, 写提醒回一句固定的话."""

    def __init__(self) -> None:
        super().__init__([])

    async def stream(self, *, system, messages, options=None, **kw):
        if system == agenda.MESSAGE_SYSTEM:
            self.chunks = [json.dumps({"message": "8 cards due; watch the coupon order."})]
        else:
            self.chunks = [json.dumps({"add": [], "update": [], "delete": []})]
        async for e in super().stream(system=system, messages=messages):
            yield e


async def activity(db, kb: str, at: datetime) -> None:
    await db.learn_answers.insert_one(
        {
            "owner_id": ALICE,
            "kb_id": kb,
            "kind": "choice",
            "prompt": "p",
            "right": False,
            "answered_at": at,
        }
    )


async def test_daily_run_does_three_steps_once_a_day(client, db) -> None:
    kb = await make_kb(client, name="Pricing")
    now = datetime.now(UTC)
    await cards(
        db, kb, ("q1", False, "choice"), ("q2", True, "choice"), at=now - timedelta(hours=1)
    )
    await activity(db, kb, now - timedelta(hours=2))
    await memories.insert(db, ALICE, "weak_point", "Coupon order", kb, now)
    fake = AgendaLLM()

    assert await agenda.run_due(db, fake, now) == 1
    plan = await db.daily_plans.find_one({})
    assert set(plan["steps_done"]) == {"memory", "plan", "message"}
    assert plan["due_total"] == 2
    # 写提醒时看到了到期数和记忆
    message_call = next(m for s, m in fake.calls if s == agenda.MESSAGE_SYSTEM)
    assert (
        "Pricing: 2 cards due" in message_call[0].content
        and "Coupon order" in message_call[0].content
    )

    # 同一天再跑: 不再调模型
    calls = len(fake.calls)
    assert await agenda.run_due(db, fake, now) == 0
    assert len(fake.calls) == calls

    today = (await client.get("/me/today", headers=as_user(ALICE))).json()["data"]
    assert today["due_total"] == 2 and today["by_kb"][0]["name"] == "Pricing"
    assert today["message"] == "8 cards due; watch the coupon order."
    assert today["minutes"] == 1


async def test_a_failed_step_is_resumed_next_time(client, db, monkeypatch) -> None:
    kb = await make_kb(client)
    now = datetime.now(UTC)
    await cards(db, kb, ("q1", False, "choice"), at=now - timedelta(hours=1))
    await activity(db, kb, now - timedelta(hours=1))

    async def boom(*a, **k):
        raise RuntimeError("db hiccup")

    real = agenda._plan
    monkeypatch.setattr(agenda, "_plan", boom)
    assert await agenda.run(db, AgendaLLM(), ALICE, now) == ["memory"]  # 停在 plan
    monkeypatch.setattr(agenda, "_plan", real)
    assert await agenda.run(db, AgendaLLM(), ALICE, now) == ["plan", "message"]  # memory 不再做


async def test_inactive_people_and_nothing_due_cost_nothing(client, db) -> None:
    fake = AgendaLLM()
    assert await agenda.run_due(db, fake, NOW) == 0  # 没有人活跃
    kb = await make_kb(client)
    await activity(db, kb, NOW - timedelta(hours=1))
    await agenda.run_due(db, fake, NOW)
    # 没有到期的卡: 不写提醒
    assert not any(s == agenda.MESSAGE_SYSTEM for s, _ in fake.calls)


async def test_refresh_without_a_platform_model_still_counts(client, db) -> None:
    kb = await make_kb(client)
    await cards(db, kb, ("q1", False, "choice"), at=datetime.now(UTC) - timedelta(hours=1))
    r = await client.post("/me/today/refresh", headers=as_user(ALICE))
    data = r.json()["data"]
    assert data["due_total"] == 1 and data["message"] is None


# - 多个实例: 扫描锁 + 每人锁 (app/core/kv), 一个人一天只跑一次 -


async def test_two_instances_sweeping_at_once_run_each_person_once(client, db) -> None:
    kb = await make_kb(client, name="Pricing")
    now = datetime.now(UTC)
    await cards(db, kb, ("q1", False, "choice"), at=now - timedelta(hours=1))
    await activity(db, kb, now - timedelta(hours=2))
    fake = AgendaLLM()

    # 两个实例的每小时循环刚好同时醒来
    counts = await asyncio.gather(agenda.run_due(db, fake, now), agenda.run_due(db, fake, now))

    assert sorted(counts) == [0, 1]  # 一个扫到了这个人, 另一个看到扫描锁被占着, 什么都不做
    messages = [s for s, _ in fake.calls if s == agenda.MESSAGE_SYSTEM]
    assert len(messages) == 1  # 提醒只写了一次 (钱只花一次)


async def test_a_sweep_left_locked_by_a_crashed_instance_expires(client, db, monkeypatch) -> None:
    from app.core import kv

    kb = await make_kb(client)
    now = datetime.now(UTC)
    await activity(db, kb, now - timedelta(hours=1))
    assert await kv.get().try_lock("agenda:sweep", "crashed-instance", 0.2)
    assert await agenda.run_due(db, AgendaLLM(), now) == 0  # 锁还在: 跳过
    await asyncio.sleep(0.4)
    assert await agenda.run_due(db, AgendaLLM(), now) == 1  # 到期了: 接着跑


async def test_sweep_skips_a_person_someone_else_is_running(client, db) -> None:
    from app.core import kv

    kb = await make_kb(client)
    now = datetime.now(UTC)
    await activity(db, kb, now - timedelta(hours=1))
    date = now.astimezone(UTC).date().isoformat()
    assert await kv.get().try_lock(f"agenda:{ALICE}:{date}", "refresh-in-progress", 60)

    assert await agenda.run_due(db, AgendaLLM(), now) == 0  # 首页的「刷新」正在给她跑
