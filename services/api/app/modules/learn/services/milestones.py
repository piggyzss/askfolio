"""里程碑: 一轮练完时看看有没有达成新的 (docs/ideas/learn/milestone-share.md).

三种, 都是只涨不降的累计数 (不做连续天数):
    answers   一共答满 100 / 500 / 1,000 … 道题
    days      一共练满 30 / 100 / 365 天 (哪天答过题就算一天, 不要求连续)
    document  一份资料的每一节都到了最高一档 (已掌握, 规则在 graph/progress.py)

一轮最多给一个, 先给最难得的 (document > answers > days); 其余的还在, 下一轮练完再给.
数量类只给到过的最高一档: 功能上线前已经答了 600 道的人, 第一次只庆祝 500, 不会连着弹 100 和 500.
同一个里程碑只给一次 (learn_milestones 上的唯一索引). 开着星星时达成送星星 (reward(), 数在 config 里).

分享卡的图片由网页画 (apps/web/src/app/api/milestone-card/), 这里只给签了名的网址:
数字都在网址里, 网页验过签名再画, 别人改不了数字, 网页也不用读数据库.
"""

import hashlib
import hmac
from collections.abc import Collection
from datetime import UTC, datetime
from typing import Any, cast
from urllib.parse import urlencode

from app.core.config import get_settings
from app.core.db import Database, MongoDoc
from app.modules.documents.api import filenames
from app.modules.learn.graph.progress import Answer, SectionState, section_state
from app.modules.learn.repositories import answers as learn_answers
from app.modules.learn.repositories import milestones as repo
from app.modules.learn.repositories import rounds as learn_rounds
from app.modules.learn.rounds.schemas import LearnMilestone, LearnMilestoneNext, LearnMilestoneStats
from app.modules.learn.services.passages import DocumentPassages
from app.modules.settings import api as settings_api

ANSWER_STEPS = (100, 500, 1000, 2000, 5000, 10000)
DAY_STEPS = (30, 100, 365)


def highest(steps: tuple[int, ...], value: int) -> int | None:
    """到过的最高一档; 一档都没到: None"""
    reached = [s for s in steps if value >= s]
    return reached[-1] if reached else None


def states_by_section(rows: list[MongoDoc], unfinished: Collection[str]) -> dict[str, SectionState]:
    by_section: dict[str, list[Answer]] = {}
    for row in rows:
        by_section.setdefault(str(row["section_id"]), []).append(cast(Answer, row))
    return {sid: section_state(a, unfinished) for sid, a in by_section.items()}


def stats_of(rows: list[MongoDoc], states: dict[str, SectionState]) -> LearnMilestoneStats:
    return LearnMilestoneStats(
        answers=len(rows),
        sections_mastered=sum(1 for s in states.values() if s == "star"),
        documents=len({str(r["doc_id"]) for r in rows}),
        days=len({r["answered_at"].astimezone(UTC).date() for r in rows}),
    )


def share_url(kind: str, count: int, stats: LearnMilestoneStats, when: datetime) -> str | None:
    """分享卡图片的网址. 参数排好序再签名 (网页按同样的顺序验)."""
    s = get_settings()
    key = s.share_card_key
    if key is None:
        return None
    params = {
        "a": stats.answers,
        "d": stats.documents,
        "k": kind,
        "m": when.strftime("%Y-%m"),
        "n": count,
        "s": stats.sections_mastered,
        "y": stats.days,
    }
    query = urlencode(sorted(params.items()))
    sig = hmac.new(key.encode(), query.encode(), hashlib.sha256).hexdigest()[:32]
    return f"{s.share_card_base_url.rstrip('/')}/api/milestone-card?{query}&sig={sig}"


async def _view(db: Database, row: MongoDoc) -> LearnMilestone:
    stats = LearnMilestoneStats(**row["stats"])
    title = None
    if row.get("doc_id"):
        title = (await filenames(db, [str(row["doc_id"])])).get(str(row["doc_id"]))
    return LearnMilestone(
        kind=row["kind"],
        count=row["count"],
        document_title=title,
        stats=stats,
        share_url=share_url(row["kind"], row["count"], stats, row["reached_at"]),
        reward=row.get("reward", 0),
    )


async def reached(db: Database, owner_id: str, kb_id: str, round_id: str) -> LearnMilestone | None:
    """这一轮刚练完: 有新达成的里程碑就记下并返回 (一轮最多一个)."""
    rows = await learn_answers.for_owner(db, owner_id)
    if not rows:
        return None
    unfinished = await learn_rounds.unfinished_ids_for_owner(db, owner_id)
    states = states_by_section(rows, unfinished)
    stats = stats_of(rows, states)
    claimed = await repo.claimed_keys(db, owner_id)

    candidates: list[dict[str, Any]] = []
    # 一份资料全部已掌握: 只看这一轮练到的资料
    this_round = {str(r["doc_id"]) for r in rows if r["round_id"] == round_id}
    sections = await DocumentPassages(db, owner_id).sections(kb_id)
    for doc_id in sorted(this_round):
        ids = [s.section_id for s in sections if s.doc_id == doc_id]
        key = f"document:{doc_id}"
        if ids and key not in claimed and all(states.get(i) == "star" for i in ids):
            candidates.append({"key": key, "kind": "document", "count": len(ids), "doc_id": doc_id})
    n = highest(ANSWER_STEPS, stats.answers)
    if n is not None and f"answers:{n}" not in claimed:
        candidates.append({"key": f"answers:{n}", "kind": "answers", "count": n})
    n = highest(DAY_STEPS, stats.days)
    if n is not None and f"days:{n}" not in claimed:
        candidates.append({"key": f"days:{n}", "kind": "days", "count": n})

    now = datetime.now(UTC)
    for c in candidates:
        row = {
            **c,
            "owner_id": owner_id,
            "kb_id": kb_id,
            "round_id": round_id,
            "stats": stats.model_dump(),
            "reward": reward(c["kind"], c["count"]),
            "reached_at": now,
        }
        if await repo.claim(db, row):
            # 奖励的星星: 先占住里程碑再加, 同一个里程碑的 key 在 star_grants 上也唯一, 不会加两次
            if row["reward"]:
                await settings_api.grant_stars(
                    db, owner_id, f"milestone:{c['key']}", "rewarded", row["reward"], "milestone", now
                )
            return await _view(db, row)
    return None


def reward(kind: str, count: int) -> int:
    """达成时送几颗星星 (记进「奖励」); 星星没开时是 0 (庆祝页不显示「+50 颗」)."""
    s = get_settings()
    if not s.stars_on:
        return 0
    if kind == "document":
        return s.star_reward_document
    table = s.star_reward_answers if kind == "answers" else s.star_reward_days
    return table.get(count, 0)


async def upcoming(db: Database, owner_id: str) -> list[LearnMilestoneNext]:
    """数量类的下一档 (答题数、天数) 和现在到哪了. 掌握类不列: 每份资料各有一个, 在学习页看."""
    stats = stats_of(await learn_answers.for_owner(db, owner_id), {})
    next_answers = _next(ANSWER_STEPS, stats.answers)
    next_days = _next(DAY_STEPS, stats.days)
    return [
        LearnMilestoneNext(
            kind="answers", current=stats.answers, target=next_answers, reward=reward("answers", next_answers or 0)
        ),
        LearnMilestoneNext(kind="days", current=stats.days, target=next_days, reward=reward("days", next_days or 0)),
    ]


def _next(steps: tuple[int, ...], value: int) -> int | None:
    return next((s for s in steps if s > value), None)


async def for_round(db: Database, owner_id: str, round_id: str) -> LearnMilestone | None:
    """刷新收获页: 这一轮练完时达成过的里程碑."""
    row = await repo.for_round(db, owner_id, round_id)
    return await _view(db, row) if row else None
