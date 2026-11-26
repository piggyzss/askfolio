"""每日计划的接口:

GET  /me/today          首页「今天」: 各知识库今天到期多少张复习卡片、大约几分钟、后台 Agent 写的一句提醒
POST /me/today/refresh  今天的三步 (整理记忆 → 算到期 → 写提醒) 重新做一遍
"""

from fastapi import APIRouter

from app.core.schemas import Resp, ok
from app.deps import CurrentUserId, Db, PlatformLlm
from app.modules.agenda import service
from app.modules.agenda.schemas import Today

router = APIRouter(tags=["agenda"])


@router.get("/me/today")
async def get_today(db: Db, user_id: CurrentUserId) -> Resp[Today]:
    return ok(await service.today(db, user_id))


@router.post("/me/today/refresh")
async def refresh_today(db: Db, user_id: CurrentUserId, platform: PlatformLlm) -> Resp[Today]:
    """没有平台模型时也能刷新: 只是不整理记忆、不写提醒."""
    return ok(await service.refresh(db, platform, user_id))
