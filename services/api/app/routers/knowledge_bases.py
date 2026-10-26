"""知识库的 HTTP 路由层。

这一层只做四件事：收参数、调 repository、翻译异常、定响应模型。
业务逻辑不在这里，持久化细节也不在这里。
"""

from fastapi import APIRouter, status

from app.deps import CurrentUserId, Db
from app.errors import NotFoundError
from app.models import ErrorResponse, KnowledgeBase, KnowledgeBaseCreate, Page
from app.repositories import knowledge_bases as repo

# APIRouter(prefix="/knowledge-bases")：建一组路由，组里所有路径都以 /knowledge-bases 开头
router = APIRouter(
    prefix="/knowledge-bases",
    tags=["knowledge-bases"],
    responses={401: {"model": ErrorResponse, "description": "缺少 X-User-Id"}},
)

# 路由装饰器
# @router.post("")：登记「POST + 前缀 + ""」，也就是 POST /knowledge-bases，处理函数是下面紧跟着的 create_knowledge_base
# 这样，FastAPI 收到请求后就去查这张表：
# POST /knowledge-bases 交给 create_knowledge_base，GET /knowledge-bases 交给 list_knowledge_bases，没有匹配的就返回 404
@router.post("", response_model=KnowledgeBase, status_code=status.HTTP_201_CREATED)
# 靠类型标注自动解析参数
# 没有 FastAPI 时要：step1-自己读请求头，自己鉴权；step2-自己读请求体，自己校验；step3-自己拿数据库连接...
# 在 FastAPI 里，只需要在参数上标注类型，FastAPI 会自动解析参数，依赖注入
# 同一份类型标注同时承担了三件事：解析参数、校验数据、生成接口文档
async def create_knowledge_base(
    payload: KnowledgeBaseCreate,
    db: Db,
    owner_id: CurrentUserId,
) -> KnowledgeBase:
    """创建知识库。

    注意这三个参数 FastAPI 分别是怎么来的：
      payload  —— 从请求体 JSON 解析并用 Pydantic 校验（失败自动返回 422）
      db       —— 从依赖注入拿到的数据库连接
      owner_id —— 从依赖注入拿到的当前用户（内部读了 X-User-Id 请求头）
    这三种来源全靠类型标注区分，不需要你手写任何解析代码。

    路由层只做四件事：收参数、调 repository、翻译异常、定响应模型。
    """
    return await repo.create(db, owner_id, payload)


@router.get("", response_model=Page[KnowledgeBase])
async def list_knowledge_bases(db: Db, owner_id: CurrentUserId) -> Page[KnowledgeBase]:
    """列出当前用户的知识库。"""
    items = await repo.list_by_owner(db, owner_id)
    return Page(items=items, total=len(items))


@router.get(
    "/{kb_id}",
    response_model=KnowledgeBase,
    responses={404: {"model": ErrorResponse, "description": "不存在，或不属于当前用户"}},
)
async def get_knowledge_base(kb_id: str, db: Db, owner_id: CurrentUserId) -> KnowledgeBase:
    """取单个知识库（Day 2 起前端详情页要用）。别人的和不存在的一样，都是 404。"""
    kb = await repo.get(db, owner_id, kb_id)
    if kb is None:
        raise NotFoundError(f"knowledge base {kb_id} not found")
    return kb
