"""公共知识库的目录、添加、移除 (2026-12-01 定的规则, docs/ideas/rag/web-docs-source.md「公共知识库」).

  目录      所有公共库 (不多, 一次给完; 搜索和标签筛选在前端, 规则在 packages/core 的 filterLibraries), 已添加的排前面, 带 added
  添加      「添加」就是「常用」: 进切换抽屉的「公共知识库」一组, 之后能提问、练习 (knowledge_bases.require_usable).
            个数有上限 (免费 3 个): 超了 PublicLibraryLimitError, details 是统一的 quota (kind = public_libraries)
  移除      只从列表里拿掉, 记录保留 (重新添加全部恢复); erase_records = 同时硬删这个人在库里的记录
添加 / 移除都不碰知识库本身: 文档、索引、图谱是大家共用的一份.
功能关着时 (config.public_libraries_on): 目录和「我添加的」是空的, 打开 / 添加一个公共库是 404 (和不存在一样);
移除不拦 (只会让自己少一个).
"""

from app.core.config import get_settings
from app.core.db import Database
from app.core.errors import KnowledgeBaseNotFoundError, PublicLibraryLimitError, quota_details
from app.modules.auth import api as auth_api
from app.modules.knowledge_bases import api as kb_api
from app.modules.knowledge_bases.schemas import CATALOG_TAGS, KnowledgeBase
from app.modules.public_libraries.schemas import PublicLibrary, PublicLibraryList


def limit_for(user_id: str) -> int:
    """这个人最多能添加几个. TODO(订阅): 订阅上线后按套餐给 public_libraries_pro (定价见 docs/release/pricing.md);
    现在所有人都是免费的数, 所以 user_id 还没用上."""
    return get_settings().public_libraries_free


def _view(kb: KnowledgeBase, added: bool) -> PublicLibrary:
    assert kb.catalog is not None
    return PublicLibrary(
        id=kb.id,
        name=kb.name,
        description=kb.description,
        document_count=kb.document_count,
        catalog=kb.catalog,
        added=added,
    )


def _on() -> bool:
    return get_settings().public_libraries_on


async def catalog(db: Database, user_id: str) -> PublicLibraryList:
    if not _on():
        return PublicLibraryList(items=[], tags=list(CATALOG_TAGS), added=0, limit=limit_for(user_id))
    mine = await kb_api.added_ids(db, user_id)
    added = set(mine)
    libraries = await kb_api.list_catalog(db)
    # 已添加的排前面 (「添加」=「常用」), 其余按名字
    libraries.sort(key=lambda kb: (kb.id not in added, kb.name.lower()))
    return PublicLibraryList(
        items=[_view(kb, kb.id in added) for kb in libraries],
        tags=list(CATALOG_TAGS),
        added=len(mine),
        limit=limit_for(user_id),
    )


async def added_libraries(db: Database, user_id: str) -> list[PublicLibrary]:
    """这个人添加着的公共库, 最近用过的在前 (切换抽屉里「公共知识库」一组)."""
    if not _on():
        return []
    out = []
    for kb_id in await kb_api.added_ids(db, user_id):  # 只有还在的 (下架了的不算)
        kb = await kb_api.get_catalog(db, kb_id)
        if kb is not None:
            out.append(_view(kb, True))
    return out


async def _require(db: Database, kb_id: str, *, opening: bool = False) -> KnowledgeBase:
    """opening: 打开 / 添加 (功能关着时当作不存在); 移除时不看开关."""
    kb = await kb_api.get_catalog(db, kb_id)
    if kb is None or (opening and not _on()):
        raise KnowledgeBaseNotFoundError(f"public library {kb_id} not found")
    return kb


async def get(db: Database, user_id: str, kb_id: str) -> PublicLibrary:
    kb = await _require(db, kb_id, opening=True)
    return _view(kb, await kb_api.is_member(db, user_id, kb_id))


async def add(db: Database, user_id: str, kb_id: str) -> PublicLibrary:
    """添加. 已经添加着的直接返回 (重复点不报错). 两个请求同时到可能多放一个: 上限是产品上的, 不是防滥用的闸."""
    kb = await _require(db, kb_id, opening=True)
    if await kb_api.is_member(db, user_id, kb_id):
        return _view(kb, True)
    used = len(await kb_api.added_ids(db, user_id))
    limit = limit_for(user_id)
    if used >= limit:
        raise PublicLibraryLimitError(
            f"at most {limit} public libraries; remove one first",
            details=quota_details("public_libraries", limit=limit, used=used),
        )
    await kb_api.add_member(db, user_id, kb_id)
    return _view(kb, True)


async def remove(db: Database, user_id: str, kb_id: str, *, erase_records: bool) -> None:
    """移除. erase_records: 同时硬删这个人在这个库里的提问、练习、复习卡、报告、记忆 (和注销账号同一张表)."""
    await _require(db, kb_id)
    if erase_records:
        await auth_api.erase_in_kb(db, user_id, kb_id)
    await kb_api.remove_member(db, user_id, kb_id, forget=erase_records)
