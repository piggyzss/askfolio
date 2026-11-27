"""记忆的接口 (设置页「Folio 记得的事」):

GET    /me/memories                列出全部记忆
PATCH  /me/memories/{id}           改一条的文字
DELETE /me/memories/{id}           删一条
DELETE /me/memories                全部删掉
POST   /me/memories/consolidate    现在整理一次 (平时每日后台 Agent 每天整理一次), 返回整理后的列表
GET    /me/memory-settings         总开关 + 上次整理的时间
PUT    /me/memory-settings         开 / 关
"""

from fastapi import APIRouter, status

from app.core.errors import LLMNotConfiguredError
from app.core.schemas import Resp, error_response_doc, ok
from app.deps import CurrentUserId, Db, PlatformLlm
from app.modules.memory import service
from app.modules.memory.schemas import Memory, MemorySettings, MemorySettingsUpdate, MemoryUpdate
from app.modules.settings import api as llm_access

router = APIRouter(tags=["memory"])


@router.get("/me/memories")
async def list_memories(db: Db, user_id: CurrentUserId) -> Resp[list[Memory]]:
    return ok(await service.list_memories(db, user_id))


@router.patch(
    "/me/memories/{memory_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    responses={404: error_response_doc("这条记忆不存在, 或者不是你的")},
)
async def edit_memory(
    memory_id: str, payload: MemoryUpdate, db: Db, user_id: CurrentUserId
) -> None:
    await service.edit(db, user_id, memory_id, payload.text)


@router.delete("/me/memories/{memory_id}", status_code=status.HTTP_204_NO_CONTENT)
async def forget_memory(memory_id: str, db: Db, user_id: CurrentUserId) -> None:
    await service.forget(db, user_id, memory_id)


@router.delete("/me/memories", status_code=status.HTTP_204_NO_CONTENT)
async def forget_all(db: Db, user_id: CurrentUserId) -> None:
    await service.forget_all(db, user_id)


@router.post(
    "/me/memories/consolidate",
    responses={
        429: error_response_doc("平台模型今天的预算用完了（PLATFORM_BUDGET_EXHAUSTED）"),
        503: error_response_doc("服务器没有配置模型"),
    },
)
async def consolidate_now(
    db: Db, user_id: CurrentUserId, platform: PlatformLlm
) -> Resp[list[Memory]]:
    """现在整理一次: 读上次之后的作答和提问, 更新记忆. 用平台的模型, 不扣用户的次数 (照样记用量)."""
    if platform is None:
        raise LLMNotConfiguredError("memory needs the platform model")
    await llm_access.ensure_platform_budget(db)  # 熔断: 今天平台的预算用完了就不整理
    await service.consolidate(db, platform, user_id)
    return ok(await service.list_memories(db, user_id))


@router.get("/me/memory-settings")
async def get_memory_settings(db: Db, user_id: CurrentUserId) -> Resp[MemorySettings]:
    return ok(await service.get_settings(db, user_id))


@router.put("/me/memory-settings")
async def set_memory_settings(
    payload: MemorySettingsUpdate, db: Db, user_id: CurrentUserId
) -> Resp[MemorySettings]:
    return ok(await service.set_enabled(db, user_id, payload.enabled))
