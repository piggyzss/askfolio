"""知识库的领域服务. 路由只调这里, 不直接碰 repository.

权限只在这里判断一次, 其他 service (文档, 问答) 也从这里拿:
  require_readable  看: 主人, visibility == public, 或者通过分享链接加入的读者 (看知识库、文档列表、文档内容、图谱)
  require_usable    提问、问答历史、MCP 查: 主人, 或者添加了这个公共知识库的人 (提问记录和额度按提问的人算)
  require_learnable 练习: 和 require_readable 一样 (能读就能练, 以前就是这样), 只是公共知识库要先添加
  公共库没添加 → PublicLibraryNotAddedError (403, 前端显示「添加」): 「添加」有个数上限, 所以不能只看就能用
  require_owned     写: 只有主人
几个函数而不是一个函数加参数: 调用方必须在名字上选一个, 审查时一眼能看出用错没有.

公共知识库的目录数据 (建库、更新日期、冻结、抓取设置) 和「谁添加了哪个」(library_members) 也从这里读写:
public_libraries 模块只通过这里, 不碰 repository.
别人的私有知识库和不存在的一样, 都是 404 (不泄露 "这个 id 存在").
"""

import secrets
from collections.abc import Awaitable, Callable
from datetime import UTC, datetime

from app.core import cleanup
from app.core.config import get_settings
from app.core.db import Database
from app.core.errors import (
    KnowledgeBaseNotFoundError,
    PublicLibraryNotAddedError,
    ShareLinksUnavailableError,
)
from app.modules.knowledge_bases import repository as kb_repo
from app.modules.knowledge_bases.schemas import (
    CatalogInfo,
    KnowledgeBase,
    KnowledgeBaseCreate,
    KnowledgeBaseShare,
    KnowledgeBaseUpdate,
)

# require_readable / require_owned 的类型: 别的 service 按 "要哪种权限" 把其中一个传进来
KbCheck = Callable[[Database, str, str], Awaitable[KnowledgeBase]]


def _not_found(kb_id: str) -> KnowledgeBaseNotFoundError:
    return KnowledgeBaseNotFoundError(f"knowledge base {kb_id} not found")


async def require_readable(db: Database, user_id: str, kb_id: str) -> KnowledgeBase:
    kb = await kb_repo.get_readable(db, user_id, kb_id, readers=get_settings().share_links_enabled)
    if kb is None:
        raise _not_found(kb_id)
    return kb


async def _require_added(db: Database, user_id: str, kb: KnowledgeBase) -> None:
    if not await kb_repo.is_member(db, user_id, kb.id):
        raise PublicLibraryNotAddedError(f"add public library {kb.id} to your libraries first")


async def require_usable(db: Database, user_id: str, kb_id: str) -> KnowledgeBase:
    """能在这个知识库里提问吗. 返回的知识库的 owner_id 是**内容的主人** (公共库是平台):
    检索的块按 (kb_id, owner_id) 过滤, 要拿它去查; 提问记录、额度、记忆仍然按提问的人算."""
    kb = await kb_repo.get_readable(db, user_id, kb_id, readers=get_settings().share_links_enabled)
    if kb is None:
        raise _not_found(kb_id)
    if kb.owner_id == user_id:
        return kb
    if kb.catalog is not None:
        await _require_added(db, user_id, kb)
        return kb
    # 别人的知识库 (公开的、分享给我的): 只能看、能练, 不能问 (和以前一样)
    raise _not_found(kb_id)


async def require_learnable(db: Database, user_id: str, kb_id: str) -> KnowledgeBase:
    """能在这个知识库里练习吗: 能读就能练 (练习记录是自己的), 公共知识库要先添加."""
    kb = await require_readable(db, user_id, kb_id)
    if kb.catalog is not None and kb.owner_id != user_id:
        await _require_added(db, user_id, kb)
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
    """软删除知识库, 并级联软删除它的文档, 原始文件, 索引任务, 问答历史;
    硬删它的索引数据 (切块, 规范文本, 章节, 建议问题, 见 documents/index/services/cleanup.py) 和学习数据 (轮次, 作答, 题型偏好, 报告).

    没有事务, 所以**先删子数据, 最后删知识库本身**:
      崩在中途: 知识库还在, 还能看到, 用户再点一次删除即可 - 每一步都能重复执行.
      反过来先删知识库: 崩在中途时知识库已经看不见, 用户没法再删;
      剩下的文档还是 deleted: false, TTL 永远不会清理 - 永久残留.

    子数据由各模块在「知识库要删了」的通知里删 (core/cleanup.py, 由 app/main.py 登记):
      文档模块  文档, 原始文件, 索引任务 (软删); 索引数据 (硬删)
      学习模块  轮次, 作答, 题型偏好, 报告 (硬删)
      问答模块  问答历史 (软删)
    这样知识库模块不用引用这些模块 (它们平时都要用知识库模块的权限检查, 互相引用会成环).
    """
    await require_owned(db, owner_id, kb_id)
    await cleanup.knowledge_base_deleting(db, kb_id)
    await kb_repo.soft_delete(db, owner_id, kb_id)


# - 分享链接: 主人生成一个链接, 登录的人打开就成了读者 (只读: 看文档、练习; 提问暂时不行) -
# 功能先关着 (config.share_links_enabled): 代码留着, 关着时下面的入口都直接拒绝.
# 退出 (leave) 不拦: 它只会让自己少看到一个, 打开以后用户也希望这个操作还算数


def _require_share_links() -> None:
    if not get_settings().share_links_enabled:
        raise ShareLinksUnavailableError("share links are turned off on this server")


async def get_share(db: Database, owner_id: str, kb_id: str) -> KnowledgeBaseShare:
    _require_share_links()
    found = await kb_repo.get_share(db, owner_id, kb_id)
    if found is None:
        raise _not_found(kb_id)
    token, readers = found
    return KnowledgeBaseShare(token=token, readers=readers)


async def start_sharing(db: Database, owner_id: str, kb_id: str) -> KnowledgeBaseShare:
    """已经在分享: 原样返回同一个链接 (点两次不会让发出去的链接失效). 没有才生成."""
    _require_share_links()
    current = await get_share(db, owner_id, kb_id)
    if current.token:
        return current
    # 随机 18 字节 (24 个字符): 猜不出来; 链接本身就是凭证, 所以只给主人看
    await kb_repo.set_share_token(db, owner_id, kb_id, secrets.token_urlsafe(18))
    return await get_share(db, owner_id, kb_id)


async def stop_sharing(db: Database, owner_id: str, kb_id: str) -> KnowledgeBaseShare:
    """链接作废, 已经加入的读者也一起移除. 想换一个新链接: 停止再重新分享."""
    _require_share_links()
    if not await kb_repo.stop_sharing(db, owner_id, kb_id):
        raise _not_found(kb_id)
    return KnowledgeBaseShare(token=None, readers=0)


async def join(db: Database, user_id: str, token: str) -> KnowledgeBase:
    _require_share_links()
    kb = await kb_repo.join(db, token, user_id)
    if kb is None:
        # 链接不对, 或者主人已经停止分享 / 删了知识库: 一律 404
        raise KnowledgeBaseNotFoundError("share link is invalid or no longer shared")
    return kb


async def leave(db: Database, user_id: str, kb_id: str) -> None:
    await kb_repo.leave(db, user_id, kb_id)


async def list_shared_with(db: Database, user_id: str) -> list[KnowledgeBase]:
    # 关着时是空列表而不是报错: 首页 (网页, 手机) 会无条件调它, 不该因此整页报错
    if not get_settings().share_links_enabled:
        return []
    return await kb_repo.list_shared_with(db, user_id)



# - 公共知识库: 平台建的库 (catalog 不为空), 主人是 config.public_library_owner -


async def create_catalog(
    db: Database, name: str, description: str, catalog: CatalogInfo, fetch_plan: dict[str, object]
) -> KnowledgeBase:
    owner = get_settings().public_library_owner
    return await kb_repo.create_catalog(db, owner, name, description, catalog, fetch_plan)


async def get_catalog(db: Database, kb_id: str) -> KnowledgeBase | None:
    return await kb_repo.get_catalog(db, kb_id)


async def list_catalog(db: Database) -> list[KnowledgeBase]:
    return await kb_repo.list_catalog(db)


async def get_fetch_plan(db: Database, kb_id: str) -> dict[str, object]:
    return await kb_repo.get_fetch_plan(db, kb_id)


async def set_fetch_plan(db: Database, kb_id: str, fetch_plan: dict[str, object]) -> None:
    await kb_repo.set_fetch_plan(db, kb_id, fetch_plan)


async def mark_checked(db: Database, kb_id: str) -> None:
    """刚查过许可证、更新过内容: 页面上的「更新于」."""
    await kb_repo.update_catalog(db, kb_id, {"checked_at": datetime.now(UTC)})


async def freeze(db: Database, old_id: str, newer_id: str) -> None:
    """旧的大版本冻结 (不再更新, 照常能用), 指向新版本 (页面顶部「有新版本」)."""
    await kb_repo.update_catalog(db, old_id, {"frozen": True, "newer_id": newer_id})


# 「添加」= 加进自己的列表 (切换抽屉「公共知识库」一组), 之后能提问、练习 (require_usable / require_learnable)


async def add_member(db: Database, user_id: str, kb_id: str) -> None:
    await kb_repo.add_member(db, user_id, kb_id)


async def remove_member(db: Database, user_id: str, kb_id: str, *, forget: bool = False) -> None:
    """移除: 默认只写 removed_at (重新添加时以前的记录全部回来); forget = 连这条记录一起删."""
    if forget:
        await kb_repo.delete_member(db, user_id, kb_id)
    else:
        await kb_repo.remove_member(db, user_id, kb_id)


async def is_member(db: Database, user_id: str, kb_id: str) -> bool:
    return await kb_repo.is_member(db, user_id, kb_id)


async def added_ids(db: Database, user_id: str) -> list[str]:
    """添加着的公共库 (还在的), 最近用过的在前."""
    return await kb_repo.member_kb_ids(db, user_id)


async def note_used(db: Database, user_id: str, kb: KnowledgeBase) -> None:
    """在公共库里提问 / 开练了: 记下时间 (切换抽屉按最近使用排). 自己的库什么都不做."""
    if kb.catalog is not None and kb.owner_id != user_id:
        await kb_repo.touch_member(db, user_id, kb.id)


async def delete_members_for_kb(db: Database, kb_id: str) -> None:
    """「知识库要删了」的通知里调 (app/main.py 登记): 公共库下架时, 添加记录一起删."""
    await kb_repo.delete_members_for_kb(db, kb_id)
