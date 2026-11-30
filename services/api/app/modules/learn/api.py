"""学习模块对外公开的函数: 删除通知 (知识库要删了, 文档删了 → 删掉相关的学习数据),
以及给记忆整理和每日后台 Agent 读的作答记录 (answers_since, answer_owners_since)."""

from app.core.db import Database
from app.modules.learn.coding import repository as coding_exercises
from app.modules.learn.exams import repository as exams
from app.modules.learn.repositories import answers, preferences, reports, rounds
from app.modules.learn.repositories.answers import owners_since as answer_owners_since
from app.modules.learn.repositories.answers import since as answers_since
from app.modules.learn.review.repositories import cards as review_cards
from app.modules.learn.review.repositories import logs as review_logs
from app.modules.learn.review.service import due_by_kb as review_due_by_kb

__all__ = [
    "answer_owners_since",
    "answers_since",
    "delete_for_docs",
    "delete_for_kb",
    "review_due_by_kb",
]


async def delete_for_kb(db: Database, kb_id: str) -> None:
    """知识库要删了: 硬删轮次 (连同存档), 作答记录, 题型设置, 报告, 按样卷出的卷子, 复习卡片和复习记录."""
    await rounds.delete_for_kb(db, kb_id)
    await answers.delete_for_kb(db, kb_id)
    await preferences.delete_for_kb(db, kb_id)
    await reports.delete_for_kb(db, kb_id)
    await exams.delete_for_kb(db, kb_id)
    await review_cards.delete_for_kb(db, kb_id)
    await review_logs.delete_for_kb(db, kb_id)  # 复习记录跟着卡片走
    await coding_exercises.delete_for_kb(db, kb_id)


async def delete_for_docs(db: Database, doc_ids: list[str]) -> None:
    """文档删了: 用到这些文档的轮次 (连同存档), 作答记录, 复习卡片和复习记录一起删."""
    await rounds.delete_for_docs(db, doc_ids)
    await answers.delete_for_docs(db, doc_ids)
    await review_cards.delete_for_docs(db, doc_ids)
    await review_logs.delete_for_docs(db, doc_ids)
