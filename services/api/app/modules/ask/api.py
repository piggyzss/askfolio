"""问答模块对外公开的函数: 最近问过的问题 (学习报告用), 某时间之后的提问 (记忆的后台整理用), 以及删除通知."""

from app.core.db import Database
from app.modules.ask import repository as _history
from app.modules.ask.repository import owners_since as question_owners_since
from app.modules.ask.repository import questions_since, recent_questions

__all__ = ["delete_for_kb", "question_owners_since", "questions_since", "recent_questions"]


async def delete_for_kb(db: Database, kb_id: str) -> None:
    """知识库要删了: 软删它的问答历史."""
    await _history.soft_delete_by_kb(db, kb_id)
