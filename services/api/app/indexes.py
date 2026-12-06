"""第 5 层: 存储. 每个模块管一个 (或一组) 集合, 是唯一直接操作 Mongo 的地方."""

from app.core.db import Database
from app.core.kv import mongo as kv_mongo
from app.modules.agenda import repository as daily_plans
from app.modules.ask import repository as ask_history
from app.modules.auth.repositories import (
    access_token_usage,
    access_tokens,
    accounts,
    qr_logins,
    refresh_tokens,
    sign_in_codes,
)
from app.modules.documents.index.repositories import chunks, sections, suggestions, versions
from app.modules.documents.jobs import repository as jobs
from app.modules.documents.photos import repository as photo_pages
from app.modules.documents.repositories import blobs
from app.modules.documents.repositories import documents as documents
from app.modules.knowledge_bases import repository as knowledge_bases
from app.modules.knowledge_graph import repository as graph_repo
from app.modules.learn.coding import repository as coding_exercises
from app.modules.learn.exams import repository as learn_exams
from app.modules.learn.repositories import (
    answers as learn_answers,
)
from app.modules.learn.repositories import (
    milestones as learn_milestones,
)
from app.modules.learn.repositories import (
    preferences as learn_preferences,
)
from app.modules.learn.repositories import (
    reports as learn_reports,
)
from app.modules.learn.repositories import (
    rounds as learn_rounds,
)
from app.modules.learn.review.repositories import cards as review_cards
from app.modules.learn.review.repositories import logs as review_logs
from app.modules.memory import repository as memories
from app.modules.profile import repository as avatars
from app.modules.settings.repositories import (
    answer_slots,
    llm_usage,
    quota,
    star_purchases,
    star_wallets,
)


async def ensure_all_indexes(db: Database) -> None:
    """建好所有集合的索引. 启动时和测试里都调它 - 新加一个带索引的仓库, 只改这一处."""
    for repo in (
        knowledge_bases,
        documents,
        blobs,
        photo_pages,
        jobs,
        chunks,
        versions,
        kv_mongo,
        quota,
        answer_slots,
        star_wallets,
        star_purchases,
        llm_usage,
        ask_history,
        accounts,
        learn_rounds,
        learn_answers,
        learn_milestones,
        learn_preferences,
        learn_reports,
        learn_exams,
        review_cards,
        review_logs,
        coding_exercises,
        memories,
        daily_plans,
        graph_repo,
        sections,
        suggestions,
        refresh_tokens,
        sign_in_codes,
        qr_logins,
        access_tokens,
        access_token_usage,
        avatars,
    ):
        await repo.ensure_indexes(db)
