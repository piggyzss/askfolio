"""里程碑: 一轮练完时检查答满 100 题这类里程碑, 只给一次, 刷新收获页还能拿回来; 分享卡网址带签名."""

import hashlib
import hmac
from datetime import UTC, datetime, timedelta
from urllib.parse import parse_qsl, urlsplit

import pytest
from app.core.config import get_settings
from app.modules.learn.rounds.schemas import LearnMilestoneStats
from app.modules.learn.services import milestones
from tests.conftest import ALICE, as_user, make_kb
from tests.test_learn_api import answer, current, learn, start  # noqa: F401  (learn 是 fixture)


@pytest.fixture(autouse=True)
def milestones_on(client, monkeypatch) -> None:  # 在 client 之后: client 会重建设置
    monkeypatch.setattr(get_settings(), "milestones_enabled", True)
    monkeypatch.setattr(get_settings(), "environment", "development")  # 开发环境的签名


def test_only_the_highest_step_reached_counts() -> None:
    assert milestones.highest(milestones.ANSWER_STEPS, 99) is None
    assert milestones.highest(milestones.ANSWER_STEPS, 100) == 100
    assert milestones.highest(milestones.ANSWER_STEPS, 640) == 500


def test_stats_count_days_not_streaks() -> None:
    day = datetime(2026, 12, 1, 9, tzinfo=UTC)
    rows = [
        {"doc_id": "d1", "section_id": "d1:0", "round_id": "r1", "right": True, "answered_at": day},
        {"doc_id": "d1", "section_id": "d1:0", "round_id": "r1", "right": True, "answered_at": day},
        {"doc_id": "d2", "section_id": "d2:0", "round_id": "r2", "right": False,
         "answered_at": day + timedelta(days=5)},
    ]
    stats = milestones.stats_of(rows, {"d1:0": "star", "d2:0": "review"})
    assert stats == LearnMilestoneStats(answers=3, sections_mastered=1, documents=2, days=2)


def test_the_share_url_is_signed() -> None:
    stats = LearnMilestoneStats(answers=1284, sections_mastered=40, documents=38, days=212)
    url = milestones.share_url("answers", 1000, stats, datetime(2026, 12, 2, tzinfo=UTC))
    assert url is not None
    parts = urlsplit(url)
    assert parts.path == "/api/milestone-card"
    pairs = parse_qsl(parts.query)
    sig = dict(pairs)["sig"]
    signed = "&".join(f"{k}={v}" for k, v in pairs if k != "sig")
    key = get_settings().share_card_key
    assert key is not None
    assert sig == hmac.new(key.encode(), signed.encode(), hashlib.sha256).hexdigest()[:32]
    assert dict(pairs)["n"] == "1000" and dict(pairs)["m"] == "2026-12"


def test_no_share_url_without_a_secret_outside_development(monkeypatch) -> None:
    monkeypatch.setattr(get_settings(), "environment", "production")
    stats = LearnMilestoneStats(answers=100, sections_mastered=0, documents=1, days=1)
    assert milestones.share_url("answers", 100, stats, datetime.now(UTC)) is None


async def _finish_round(client, kb_id: str) -> dict:
    round_id = (await start(client, kb_id)).json()["data"]["id"]
    done: dict = {}
    for i in range(10):
        done = (await answer(client, round_id, i, "1")).json()["data"]
    assert done["status"] == "finished"
    return done


async def test_the_hundredth_answer_is_celebrated_once(client, db, learn) -> None:  # noqa: F811
    kb_id = await make_kb(client)
    # 以前已经答了 95 道 (另一份资料, 好几天前)
    old = datetime.now(UTC) - timedelta(days=3)
    await db.learn_answers.insert_many(
        [
            {"owner_id": ALICE, "kb_id": kb_id, "doc_id": "old", "section_id": "old:0",
             "round_id": "old-round", "right": True, "answered_at": old}
            for _ in range(95)
        ]
    )
    done = await _finish_round(client, kb_id)
    m = done["milestone"]
    assert (m["kind"], m["count"], m["reward"]) == ("answers", 100, 0)
    assert m["stats"]["answers"] == 105 and m["stats"]["days"] == 2
    assert m["share_url"].startswith("http://localhost:3001/api/milestone-card?")
    # 刷新收获页: 还是这个里程碑
    assert (await current(client, done["id"]))["milestone"] == m
    # 下一轮: 没有新的
    again = await _finish_round(client, kb_id)
    assert again["milestone"] is None
    assert await db.learn_milestones.count_documents({"owner_id": ALICE}) == 1


async def test_no_milestone_when_the_feature_is_off(client, db, learn, monkeypatch) -> None:  # noqa: F811
    monkeypatch.setattr(get_settings(), "milestones_enabled", False)
    kb_id = await make_kb(client)
    await db.learn_answers.insert_many(
        [{"owner_id": ALICE, "kb_id": kb_id, "doc_id": "old", "section_id": "old:0",
          "round_id": "old-round", "right": True, "answered_at": datetime.now(UTC)}
         for _ in range(95)]
    )
    done = await _finish_round(client, kb_id)
    assert done["milestone"] is None
    assert await db.learn_milestones.count_documents({}) == 0


async def test_with_stars_on_a_milestone_gives_stars_once(client, db, learn, monkeypatch) -> None:  # noqa: F811
    monkeypatch.setattr(get_settings(), "stars_enabled", True)
    kb_id = await make_kb(client)
    await db.learn_answers.insert_many(
        [{"owner_id": ALICE, "kb_id": kb_id, "doc_id": "old", "section_id": "old:0",
          "round_id": "old-round", "right": True, "answered_at": datetime.now(UTC)}
         for _ in range(95)]
    )
    done = await _finish_round(client, kb_id)
    reward = get_settings().star_reward_answers[100]
    assert done["milestone"]["reward"] == reward
    assert (await current(client, done["id"]))["milestone"]["reward"] == reward  # 刷新不再加
    stars = (await client.get("/me/stars", headers=as_user(ALICE))).json()["data"]
    assert (stars["rewarded"], stars["bought"]) == (reward, 0)
