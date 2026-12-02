"""用户设置接口: 自己的模型和 key, 回答偏好, 模型参数, 用量.

key 只进不出: 保存时传明文 (经过 Next.js 服务端转发, 浏览器 → Next.js → FastAPI 全程 HTTPS),
之后任何接口都只返回最后 4 位.
"""

from datetime import UTC, datetime

from fastapi import APIRouter

from app.core.config import get_settings
from app.core.schemas import Resp, error_response_doc, ok
from app.deps import CurrentUserId, Db, PlatformLlm, UserLlmFactory
from app.modules.auth import api as auth_api
from app.modules.settings.schemas import (
    AppConfig,
    Features,
    LlmCredentialSave,
    LlmPreferenceUpdate,
    LlmSettings,
    StarBalance,
    StarPurchase,
    StarPurchaseResult,
    UsageSummary,
)
from app.modules.settings.services import settings as service
from app.modules.settings.services import stars

router = APIRouter(prefix="/me", tags=["settings"])
# 不用登录的: App 一打开 (还没登录) 就要问
public = APIRouter(prefix="/app", tags=["app"])


@router.get("/llm-settings")
async def get_llm_settings(
    db: Db, user_id: CurrentUserId, platform: PlatformLlm
) -> Resp[LlmSettings]:
    return ok(await service.get(db, platform, user_id))


@router.get("/stars")
async def get_stars(db: Db, user_id: CurrentUserId) -> Resp[StarBalance]:
    """星星余额 (「我的」最上面那块、快用完时的小胶囊). 开关关着时也能调, 前端按 features.stars 决定显不显示."""
    return ok(await stars.balance(db, user_id, datetime.now(UTC)))


@router.post(
    "/stars/purchases",
    responses={
        422: error_response_doc("App Store 的交易验不过"),
        409: error_response_doc("这笔交易已经算给了另一个账号"),
    },
)
async def redeem_star_purchase(payload: StarPurchase, db: Db, user_id: CurrentUserId) -> Resp[StarPurchaseResult]:
    """买完加油包: 验过苹果的签名后把星星加进「购买」. 同一笔交易重复交只加一次 (照样返回成功)."""
    return ok(await stars.redeem_purchase(db, user_id, payload.signed_transaction, datetime.now(UTC)))


@router.put(
    "/llm-settings/credential",
    responses={
        422: error_response_doc("key / 模型被服务商拒绝，或换了服务商却没给 key"),
        503: error_response_doc("服务商暂时不可用，或服务端不能保存 key"),
    },
)
async def save_llm_credential(
    payload: LlmCredentialSave,
    db: Db,
    user_id: CurrentUserId,
    platform: PlatformLlm,
    factory: UserLlmFactory,
) -> Resp[LlmSettings]:
    await service.save_credential(db, factory, user_id, payload)
    return ok(await service.get(db, platform, user_id))


@router.delete("/llm-settings/credential")
async def delete_llm_credential(
    db: Db, user_id: CurrentUserId, platform: PlatformLlm
) -> Resp[LlmSettings]:
    await service.delete_credential(db, user_id)
    return ok(await service.get(db, platform, user_id))


@router.patch("/llm-settings")
async def update_llm_preference(
    payload: LlmPreferenceUpdate, db: Db, user_id: CurrentUserId, platform: PlatformLlm
) -> Resp[LlmSettings]:
    """先用谁的 key, 回答偏好, 模型参数: 只改传了的那几项."""
    await service.update(db, user_id, payload)
    return ok(await service.get(db, platform, user_id))


@router.get("/usage")
async def get_usage(db: Db, user_id: CurrentUserId) -> Resp[UsageSummary]:
    """这个月的用量 (回答次数, token), 按免费回答 / 自己的 key 分开."""
    return ok(await service.usage(db, user_id))


@public.get("/config")
async def app_config() -> Resp[AppConfig]:
    """网页和手机 App 都来问: 最低版本 (比它旧的 App 先更新), 哪些功能开着. 不用登录, 不碰数据库."""
    s = get_settings()
    features = Features(
        photo_upload=s.photos_enabled,
        phone_sign_in=auth_api.phone_sign_in_available(),
        share_links=s.share_links_enabled,
        locale_switch=s.answer_language_choice,
        follow_up_switch=s.follow_up_switch_enabled,
        more_ways=s.more_ways_on,
        mcp=s.mcp_on,
        public_libraries=s.public_libraries_on,
        upgrade_offer=s.upgrade_offer_enabled,
        milestones=s.milestones_on,
        stars=s.stars_on,
    )
    return ok(AppConfig(min_app_version=s.min_app_version, photo_upload=s.photos_enabled, features=features))
