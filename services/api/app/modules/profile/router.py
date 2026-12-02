"""个人资料接口 (设置页「个人资料」, 手机 App 的「我的」): 昵称和头像. 只能改自己的.

GET    /me/profile              当前资料 + 自己设过什么
PUT    /me/profile/nickname     改昵称 (空 = 恢复成登录方式带来的名字)
PUT    /me/profile/avatar       上传头像图片 (已经裁好缩好的, 300KB 以内的 PNG / JPEG / WebP)
DELETE /me/profile/avatar       移除上传的照片, 回到默认头像
GET    /me/profile/avatar       取自己上传的那张图片
GET    /me/profile/ai-consent   用 AI 之前同意过哪一版说明 (记在账号上, 手机和网页共用)
PUT    /me/profile/ai-consent   同意 (记下版本号)
"""

from typing import Annotated

from fastapi import APIRouter, File, Response, UploadFile

from app.core.schemas import Resp, error_response_doc, ok
from app.deps import CurrentUserId, Db
from app.modules.profile import service
from app.modules.profile.schemas import AiConsent, AiConsentUpdate, NicknameUpdate, ProfileSettings

router = APIRouter(prefix="/me/profile", tags=["profile"])


@router.get("")
async def get_profile(db: Db, user_id: CurrentUserId) -> Resp[ProfileSettings]:
    return ok(await service.get_settings(db, user_id))


@router.put("/nickname")
async def set_nickname(
    payload: NicknameUpdate, db: Db, user_id: CurrentUserId
) -> Resp[ProfileSettings]:
    return ok(await service.set_nickname(db, user_id, payload.nickname))


@router.put(
    "/avatar",
    responses={
        413: error_response_doc("图片太大 (details.max_bytes)"),
        415: error_response_doc("不是 PNG / JPEG / WebP"),
    },
)
async def upload_avatar(
    db: Db, user_id: CurrentUserId, file: Annotated[UploadFile, File()]
) -> Resp[ProfileSettings]:
    # 多读一个字节: 超过上限就知道太大了, 不用把整个大文件读进内存
    data = await file.read(service.MAX_AVATAR_BYTES + 1)
    return ok(await service.upload(db, user_id, data))


@router.delete("/avatar")
async def reset_avatar(db: Db, user_id: CurrentUserId) -> Resp[ProfileSettings]:
    return ok(await service.reset_avatar(db, user_id))


@router.get(
    "/avatar",
    response_class=Response,
    responses={200: {"content": {"image/*": {}}}, 404: error_response_doc("没有上传过头像")},
)
async def get_avatar(db: Db, user_id: CurrentUserId) -> Response:
    data, content_type = await service.read_avatar(db, user_id)
    # 地址里带着 version (?v=3): 同一个地址的内容不会变, 可以放心缓存
    return Response(
        content=data,
        media_type=content_type,
        headers={"Cache-Control": "private, max-age=31536000, immutable"},
    )


@router.get("/ai-consent")
async def get_ai_consent(db: Db, user_id: CurrentUserId) -> Resp[AiConsent]:
    return ok(await service.get_ai_consent(db, user_id))


@router.put("/ai-consent")
async def set_ai_consent(payload: AiConsentUpdate, db: Db, user_id: CurrentUserId) -> Resp[AiConsent]:
    return ok(await service.set_ai_consent(db, user_id, payload.version))
