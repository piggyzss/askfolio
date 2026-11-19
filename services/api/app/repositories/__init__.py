"""第 5 层: 存储. 每个模块管一个 (或一组) 集合, 是唯一直接操作 Mongo 的地方."""

from app.db import Database
from app.repositories import (
    accounts,
    ask_history,
    avatars,
    chunks,
    documents,
    jobs,
    knowledge_bases,
    learn_answers,
    learn_preferences,
    learn_reports,
    learn_rounds,
    llm_usage,
    quota,
    refresh_tokens,
    sections,
    sign_in_codes,
    suggestions,
)


async def ensure_all_indexes(db: Database) -> None:
    """建好所有集合的索引. 启动时和测试里都调它 - 新加一个带索引的仓库, 只改这一处."""
    for repo in (
        knowledge_bases,
        documents,
        jobs,
        chunks,
        quota,
        llm_usage,
        ask_history,
        accounts,
        learn_rounds,
        learn_answers,
        learn_preferences,
        learn_reports,
        sections,
        suggestions,
        refresh_tokens,
        sign_in_codes,
        avatars,
    ):
        await repo.ensure_indexes(db)
