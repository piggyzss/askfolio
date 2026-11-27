"""知识点图谱的接口:

GET  /knowledge-bases/{id}/graph   图谱 (状态 + 概念 + 关系 + 各组的标题和摘要); 能读这个知识库就能看
POST /knowledge-bases/{id}/graph   (重新) 生成: 只有主人; 在后台跑, 马上返回「生成中」, 页面轮询
"""

from fastapi import APIRouter, status

from app.core.schemas import Resp, error_response_doc, ok
from app.deps import CurrentUserId, Db, PlatformLlm
from app.modules.knowledge_graph import service
from app.modules.knowledge_graph.schemas import KnowledgeGraph

router = APIRouter(tags=["graph"])


@router.get(
    "/knowledge-bases/{kb_id}/graph",
    responses={404: error_response_doc("知识库不存在或没有权限")},
)
async def get_graph(kb_id: str, db: Db, user_id: CurrentUserId) -> Resp[KnowledgeGraph]:
    return ok(await service.get_graph(db, user_id, kb_id))


@router.post(
    "/knowledge-bases/{kb_id}/graph",
    status_code=status.HTTP_202_ACCEPTED,
    responses={
        404: error_response_doc("知识库不存在或不是你的"),
        409: error_response_doc("正在生成, 或者刚生成过"),
        429: error_response_doc("平台模型今天的预算用完了（PLATFORM_BUDGET_EXHAUSTED）"),
        503: error_response_doc("服务器没有配置模型"),
    },
)
async def build_graph(
    kb_id: str, db: Db, user_id: CurrentUserId, platform: PlatformLlm
) -> Resp[KnowledgeGraph]:
    """用平台的模型 (记在后台用量里, 不扣用户的次数). 一个知识库最多 60 节进图谱."""
    return ok(await service.start_build(db, platform, user_id, kb_id))
