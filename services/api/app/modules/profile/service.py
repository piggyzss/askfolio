"""个人资料: 昵称和头像.

规则:
  - 自己设的优先: 有 nickname 就显示它, 没有才用登录方式带来的名字
    (GitHub / Google 的; 手机号用户没有名字, 界面显示尾号)
  - 头像: 自己上传的图片优先, 没有就用登录方式带来的图片地址, 都没有界面画默认头像
  - 登录不会覆盖自己设的: 第三方的名字和头像存在另外的字段, 每次登录照常刷新
    (见 auth/repositories/users.py)

头像图片由客户端先裁成正方形, 缩到 256 像素再上传;
这里只检查大小和格式 (看文件开头的字节, 不信文件名).
"""

from datetime import UTC, datetime

from app.core.db import Database
from app.core.errors import (
    AvatarNotFoundError,
    AvatarTooLargeError,
    AvatarUnsupportedError,
    SessionExpiredError,
)
from app.modules.auth.api import signed_in
from app.modules.auth.repositories import users
from app.modules.profile import repository as avatars
from app.modules.profile.schemas import AiConsent, ProfileSettings

# 256 × 256 的 WebP / JPEG 一般 10-40KB; 留足余量, 但挡住没缩过的原图
MAX_AVATAR_BYTES = 300_000

# 文件开头的几个字节 → 格式
_SIGNATURES = (
    (b"\x89PNG\r\n\x1a\n", "image/png"),
    (b"\xff\xd8\xff", "image/jpeg"),
)


def sniff_image(data: bytes) -> str | None:
    """按文件内容判断是不是我们收的三种图片, 返回 content type; 不是返回 None."""
    for magic, content_type in _SIGNATURES:
        if data.startswith(magic):
            return content_type
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    return None


async def _profile(db: Database, user_id: str) -> users.Profile:
    profile = await users.get_profile(db, user_id)
    if profile is None:
        # 有效的身份, 但用户文档没了 (以后做 "删除账号" 时会出现): 当作登录失效
        raise SessionExpiredError("user no longer exists")
    return profile


async def get_settings(db: Database, user_id: str) -> ProfileSettings:
    p = await _profile(db, user_id)
    return ProfileSettings(
        user=signed_in(p),
        nickname=p.nickname,
        provider_name=p.provider_name,
        provider_image=p.provider_image,
        custom_avatar=bool(p.avatar and p.avatar.get("kind") != "url"),
    )


async def set_nickname(db: Database, user_id: str, nickname: str | None) -> ProfileSettings:
    await _profile(db, user_id)
    cleaned = (nickname or "").strip() or None  # 空白 = 不用自己的昵称了
    await users.set_nickname(db, user_id, cleaned, datetime.now(UTC))
    return await get_settings(db, user_id)


async def upload(db: Database, user_id: str, data: bytes) -> ProfileSettings:
    await _profile(db, user_id)
    if len(data) > MAX_AVATAR_BYTES:
        raise AvatarTooLargeError(
            "avatar image is too large", details={"max_bytes": MAX_AVATAR_BYTES}
        )
    content_type = sniff_image(data)
    if content_type is None:
        raise AvatarUnsupportedError("avatar must be a PNG, JPEG or WebP image")
    now = datetime.now(UTC)
    version = await avatars.save(db, user_id, data, content_type, now)
    await users.set_avatar(db, user_id, {"kind": "upload", "version": version}, now)
    return await get_settings(db, user_id)


async def reset_avatar(db: Database, user_id: str) -> ProfileSettings:
    """移除上传的照片: 有第三方的头像就用它, 没有就是 null (界面画默认头像)."""
    await _profile(db, user_id)
    await users.set_avatar(db, user_id, None, datetime.now(UTC))
    await avatars.delete(db, user_id)
    return await get_settings(db, user_id)


async def read_avatar(db: Database, user_id: str) -> tuple[bytes, str]:
    found = await avatars.load(db, user_id)
    if found is None:
        raise AvatarNotFoundError("no uploaded avatar")
    return found


async def get_ai_consent(db: Database, user_id: str) -> AiConsent:
    return AiConsent(version=await users.get_ai_consent(db, user_id))


async def set_ai_consent(db: Database, user_id: str, version: str) -> AiConsent:
    await _profile(db, user_id)  # 用户文档没了: 当作登录失效
    await users.set_ai_consent(db, user_id, version, datetime.now(UTC))
    return AiConsent(version=version)
