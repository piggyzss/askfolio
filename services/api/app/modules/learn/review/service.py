"""复习: 答过的题 → 复习卡片 → 到期了拿出来练 → 按评分排下一次. 不调模型.

一轮练习里答完一道题 (round.py 的 _record_answers)
    → add_from_round: 生成卡片, 按这次的对错做第一次排期 (答错 1 分钟后、答对 10 分钟后再见)
复习页
    → due_deck: 这个知识库现在到期的卡 (最早到期的在前)
    → review: 选择题按对错评分, 闪卡 / 用自己的话讲由用户自己评; 排下一次

每评一次分 (包括 add_from_round 的第一次) 都往 review_logs 追加一条 (repositories/logs.py):
卡片只存最新状态, 完整历史留给以后按每个人的记录优化 FSRS 参数.
"""

from collections.abc import Sequence
from datetime import UTC, datetime
from typing import Any

from bson import ObjectId

from app.core.db import Database
from app.core.errors import ReviewCardNotFoundError
from app.modules.documents.api import split_section_id
from app.modules.knowledge_bases.api import require_learnable
from app.modules.learn.review import schedule
from app.modules.learn.review.repositories import cards as repo
from app.modules.learn.review.repositories import logs
from app.modules.learn.review.schemas import (
    ReviewCard,
    ReviewDeck,
    ReviewOutcome,
)
from app.modules.learn.review.schemas import (
    ReviewRating as Rating,
)

DECK_SIZE = 20


async def add_from_round(
    db: Database,
    owner_id: str,
    kb_id: str,
    round_id: str,
    questions: Sequence[dict[str, Any]],
    results: Sequence[dict[str, Any]],
    now: datetime,
) -> None:
    by_id = {q["id"]: q for q in questions}
    for r in results:
        q = by_id[r["question_id"]]
        rating = schedule.rating_for(r["right"], r.get("followed_up", False))
        fsrs = schedule.first(rating, now)
        card_id = ObjectId()
        doc_id = split_section_id(r["section_id"])[0]
        inserted = await repo.insert(
            db,
            {
                "_id": card_id,
                "owner_id": owner_id,
                "kb_id": kb_id,
                "doc_id": doc_id,
                "section_id": r["section_id"],
                "round_id": round_id,
                "question_id": q["id"],
                "kind": q["kind"],
                "prompt": q["prompt"],
                "choices": q.get("choices"),
                "answer": q["answer"],
                "explanation": q.get("explanation", ""),
                "sources": q.get("sources", []),
                "takeaway": q.get("takeaway", ""),
                "fsrs": fsrs,
                "due": schedule.due_of(fsrs),
                "reps": 1,
                "lapses": 0 if r["right"] else 1,
                "last_rating": None,
                "created_at": now,
                "updated_at": now,
            },
        )
        # 只在卡片真的插进去时记第一次: 重试时卡片已经有了 (insert 返回 False), 不会多记一条
        if inserted:
            await logs.add(
                db,
                owner_id=owner_id,
                card_id=str(card_id),
                kb_id=kb_id,
                doc_id=doc_id,
                rating=rating,
                state_before=schedule.snapshot(schedule.new(now)),
                elapsed_days=None,
                reviewed_at=now,
            )


def _view(doc: dict[str, Any]) -> ReviewCard:
    return ReviewCard(
        id=str(doc["_id"]),
        kind=doc["kind"],
        prompt=doc["prompt"],
        choices=doc.get("choices"),
        answer=doc["answer"],
        explanation=doc.get("explanation", ""),
        sources=doc.get("sources", []),
        takeaway=doc.get("takeaway", ""),
        reps=doc.get("reps", 0),
    )


async def due_deck(db: Database, owner_id: str, kb_id: str) -> ReviewDeck:
    await require_learnable(db, owner_id, kb_id)
    now = datetime.now(UTC)
    cards = await repo.due(db, owner_id, kb_id, now, DECK_SIZE)
    total = await repo.count_due(db, owner_id, kb_id, now)
    return ReviewDeck(due_total=total, cards=[_view(c) for c in cards])


async def review(
    db: Database, owner_id: str, card_id: str, rating: Rating, choice: int | None
) -> ReviewOutcome:
    """复习一张. 选择题传 choice (选了第几个), 评分按对错算, 忽略 rating; 其他题型用 rating."""
    doc = await repo.get_owned(db, owner_id, card_id)
    if doc is None:
        raise ReviewCardNotFoundError("review card not found")
    right: bool | None = None
    if doc["kind"] == "choice" and choice is not None:
        right = choice == doc["answer"]
        rating = "good" if right else "again"
    now = datetime.now(UTC)
    fsrs = schedule.review(doc["fsrs"], rating, now)
    due = schedule.due_of(fsrs)
    await repo.save_review(db, ObjectId(doc["_id"]), fsrs, due, rating, now)
    # 先存卡片再记历史: 中途崩了最多少一条记录, 不会出现「记了但没排上」
    await logs.add(
        db,
        owner_id=owner_id,
        card_id=str(doc["_id"]),
        kb_id=doc["kb_id"],
        doc_id=doc["doc_id"],
        rating=rating,
        state_before=schedule.snapshot(doc["fsrs"]),
        elapsed_days=schedule.elapsed_days(doc["fsrs"], now),
        reviewed_at=now,
    )
    return ReviewOutcome(right=right, rating=rating, next_due=due)


async def due_by_kb(db: Database, owner_id: str, until: datetime) -> dict[str, int]:
    return await repo.due_by_kb(db, owner_id, until)
