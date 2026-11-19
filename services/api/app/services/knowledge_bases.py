"""知识库的领域服务. 路由只调这里, 不直接碰 repository.

权限只在这里判断一次, 其他 service (文档, 问答) 也从这里拿:
  require_readable  读: 主人, 或 visibility == public
  require_owned     写: 只有主人
两个函数而不是一个函数加参数: 调用方必须在名字上选一个, 审查时一眼能看出用错没有.
别人的私有知识库和不存在的一样, 都是 404 (不泄露 "这个 id 存在").
"""

from collections.abc import Awaitable, Callable

from app.db import Database
from app.errors import KnowledgeBaseNotFoundError
from app.models import KnowledgeBase, KnowledgeBaseCreate, KnowledgeBaseUpdate
from app.repositories import ask_history as history_repo
from app.repositories import chunks as chunk_repo
from app.repositories import documents as doc_repo
from app.repositories import jobs as job_repo
from app.repositories import knowledge_bases as kb_repo
from app.repositories import learn_answers, learn_preferences, learn_reports, learn_rounds
from app.repositories import sections as section_repo
from app.repositories import suggestions as suggestion_repo
from app.repositories import texts as text_repo

# require_readable / require_owned 的类型: 别的 service 按 "要哪种权限" 把其中一个传进来
KbCheck = Callable[[Database, str, str], Awaitable[KnowledgeBase]]


def _not_found(kb_id: str) -> KnowledgeBaseNotFoundError:
    return KnowledgeBaseNotFoundError(f"knowledge base {kb_id} not found")


async def require_readable(db: Database, user_id: str, kb_id: str) -> KnowledgeBase:
    kb = await kb_repo.get_readable(db, user_id, kb_id)
    if kb is None:
        raise _not_found(kb_id)
    return kb


async def require_owned(db: Database, user_id: str, kb_id: str) -> KnowledgeBase:
    kb = await kb_repo.get_owned(db, user_id, kb_id)
    if kb is None:
        raise _not_found(kb_id)
    return kb


async def create(db: Database, owner_id: str, payload: KnowledgeBaseCreate) -> KnowledgeBase:
    return await kb_repo.create(db, owner_id, payload)


async def list_owned(db: Database, owner_id: str) -> list[KnowledgeBase]:
    return await kb_repo.list_by_owner(db, owner_id)


async def list_public(db: Database, viewer_id: str) -> list[KnowledgeBase]:
    """别人公开的知识库. 自己的不在这里 (已经在 "你的知识库" 里了)."""
    return await kb_repo.list_public(db, viewer_id)


async def update(
    db: Database, owner_id: str, kb_id: str, payload: KnowledgeBaseUpdate
) -> KnowledgeBase:
    kb = await kb_repo.update(db, owner_id, kb_id, payload)
    if kb is None:
        raise _not_found(kb_id)
    return kb


async def delete(db: Database, owner_id: str, kb_id: str) -> None:
    """软删除知识库, 并级联软删除它的文档, 原始文件, 索引任务, 问答历史, 硬删它的切块.

    没有事务, 所以**先删子数据, 最后删知识库本身**:
      崩在中途: 知识库还在, 还能看到, 用户再点一次删除即可 - 每一步都能重复执行.
      反过来先删知识库: 崩在中途时知识库已经看不见, 用户没法再删;
      剩下的文档还是 deleted: false, TTL 永远不会清理 - 永久残留.
    """
    await require_owned(db, owner_id, kb_id)
    doc_ids = await doc_repo.soft_delete_by_kb(db, kb_id)
    await doc_repo.soft_delete_blobs(db, doc_ids)
    await job_repo.soft_delete_by_docs(db, doc_ids)
    await chunk_repo.delete_by_docs(db, doc_ids)
    await text_repo.delete_by_docs(db, doc_ids)
    await section_repo.delete_by_docs(db, doc_ids)
    await suggestion_repo.delete_by_docs(db, doc_ids)
    await learn_rounds.delete_for_kb(db, kb_id)
    await learn_answers.delete_for_kb(db, kb_id)
    await learn_preferences.delete_for_kb(db, kb_id)
    await learn_reports.delete_for_kb(db, kb_id)
    await history_repo.soft_delete_by_kb(db, kb_id)
    await kb_repo.soft_delete(db, owner_id, kb_id)
