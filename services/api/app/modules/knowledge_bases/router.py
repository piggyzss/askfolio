"""知识库的 HTTP 路由层.

这一层只做三件事: 收参数, 调 service, 定状态码和响应模型.
权限, 业务逻辑在 service, 持久化在 repository; 领域异常由 main.py 统一翻译成错误响应.
"""

from typing import Any

from fastapi import APIRouter, Response, status

from app.core.schemas import Page, Resp, error_response_doc, ok
from app.deps import CurrentUserId, Db
from app.modules.knowledge_bases import service
from app.modules.knowledge_bases.schemas import (
    KnowledgeBase,
    KnowledgeBaseCreate,
    KnowledgeBaseShare,
    KnowledgeBaseUpdate,
)

# APIRouter(prefix="/knowledge-bases"): 建一组路由, 组里所有路径都以 /knowledge-bases 开头
router = APIRouter(
    prefix="/knowledge-bases",
    tags=["knowledge-bases"],
)

# router 不只是一个变量，它是一个 APIRouter 对象
# prefix 作为它的属性存在这个对象里
# @router.post(...) 是调用这个对象自己的方法，所以登记路由时能读到自己身上的前缀


# 路由装饰器
# @router.post(""): 登记 "POST + 前缀 + """, 也就是 POST /knowledge-bases, 处理函数是下面紧跟着的 create_knowledge_base
# 这样, FastAPI 收到请求后就去查这张表:
# POST /knowledge-bases 交给 create_knowledge_base, GET /knowledge-bases 交给 list_knowledge_bases, 没有匹配的就返回 404
@router.post("", status_code=status.HTTP_201_CREATED)
# 靠类型标注自动解析参数
# 没有 FastAPI 时要: step1-自己读请求头, 自己鉴权; step2-自己读请求体, 自己校验; step3-自己拿数据库连接...
# 在 FastAPI 里, 只需要在参数上标注类型, FastAPI 会自动解析参数, 依赖注入
# 同一份类型标注同时承担了三件事: 解析参数, 校验数据, 生成接口文档
async def create_knowledge_base(
    payload: KnowledgeBaseCreate,
    db: Db,
    owner_id: CurrentUserId,
) -> Resp[KnowledgeBase]:
    """创建知识库.

    注意这三个参数 FastAPI 分别是怎么来的:
      payload  - 从请求体 JSON 解析并用 Pydantic 校验 (失败自动返回 422)
      db       - 从依赖注入拿到的数据库连接
      owner_id - 从依赖注入拿到的当前用户 (内部读了 X-User-Id 请求头)
    这三种来源全靠类型标注区分, 不需要你手写任何解析代码.

    """
    return ok(await service.create(db, owner_id, payload))


@router.get("")
async def list_knowledge_bases(db: Db, owner_id: CurrentUserId) -> Resp[Page[KnowledgeBase]]:
    """列出当前用户的知识库."""
    return ok(Page.of(await service.list_owned(db, owner_id)))


# 注意顺序: /public 必须写在 /{kb_id} 前面.
# FastAPI 按登记顺序匹配, 反过来的话 "public" 会被当成一个 kb_id, 走进详情接口返回 404.
@router.get("/public")
async def list_public_knowledge_bases(db: Db, user_id: CurrentUserId) -> Resp[Page[KnowledgeBase]]:
    """别人公开的知识库 (首页 "公开知识库" 列表). 只有登录用户能看."""
    return ok(Page.of(await service.list_public(db, user_id)))


_NOT_FOUND: dict[int | str, dict[str, Any]] = {404: error_response_doc("不存在，或你没有权限")}


# 放在 /{kb_id} 前面: 不然 "shared" 会被当成一个知识库 id
@router.get("/shared")
async def list_shared_knowledge_bases(db: Db, user_id: CurrentUserId) -> Resp[Page[KnowledgeBase]]:
    """别人通过分享链接分享给我的知识库 (首页「分享给我的」)."""
    items = await service.list_shared_with(db, user_id)
    return ok(Page(items=items, total=len(items)))


@router.get("/{kb_id}", responses=_NOT_FOUND)
async def get_knowledge_base(kb_id: str, db: Db, user_id: CurrentUserId) -> Resp[KnowledgeBase]:
    """取单个知识库. 主人能看; 公开的知识库所有登录用户都能看 (只读).

    别人的私有知识库和不存在的一样, 都是 404.
    """
    return ok(await service.require_readable(db, user_id, kb_id))


@router.patch("/{kb_id}", responses=_NOT_FOUND)
async def update_knowledge_base(
    kb_id: str, payload: KnowledgeBaseUpdate, db: Db, owner_id: CurrentUserId
) -> Resp[KnowledgeBase]:
    """修改名称, 描述, 可见性. 只有主人能改; 别人的 (哪怕是公开的) 一律 404."""
    return ok(await service.update(db, owner_id, kb_id, payload))


@router.delete("/{kb_id}", status_code=status.HTTP_204_NO_CONTENT, responses=_NOT_FOUND)
async def delete_knowledge_base(kb_id: str, db: Db, owner_id: CurrentUserId) -> Response:
    """删除知识库 (软删除), 连同它的文档. 保留期内数据还在, 到期自动清理.

    204 No Content: 删除成功, 没有响应体可返回.
    """
    await service.delete(db, owner_id, kb_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# - 分享链接 (主人): 看、生成、停止 -


@router.get("/{kb_id}/share", responses=_NOT_FOUND)
async def get_share(kb_id: str, db: Db, owner_id: CurrentUserId) -> Resp[KnowledgeBaseShare]:
    return ok(await service.get_share(db, owner_id, kb_id))


@router.post("/{kb_id}/share", responses=_NOT_FOUND)
async def start_sharing(kb_id: str, db: Db, owner_id: CurrentUserId) -> Resp[KnowledgeBaseShare]:
    return ok(await service.start_sharing(db, owner_id, kb_id))


@router.delete("/{kb_id}/share", responses=_NOT_FOUND)
async def stop_sharing(kb_id: str, db: Db, owner_id: CurrentUserId) -> Resp[KnowledgeBaseShare]:
    return ok(await service.stop_sharing(db, owner_id, kb_id))


@router.delete("/{kb_id}/share/me", status_code=status.HTTP_204_NO_CONTENT)
async def leave_share(kb_id: str, db: Db, user_id: CurrentUserId) -> Response:
    """读者自己退出 (不再出现在「分享给我的」里)."""
    await service.leave(db, user_id, kb_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# - 拿着分享链接加入 (任何登录的人) -

shares = APIRouter(prefix="/shares", tags=["knowledge-bases"])


@shares.post("/{token}/join", responses=_NOT_FOUND)
async def join_share(token: str, db: Db, user_id: CurrentUserId) -> Resp[KnowledgeBase]:
    return ok(await service.join(db, user_id, token))

