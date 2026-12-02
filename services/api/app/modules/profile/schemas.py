"""个人资料的请求 / 响应模型."""


from pydantic import BaseModel, Field

from app.modules.auth.schemas import SignedInUser


class ProfileSettings(BaseModel):
    """设置页「个人资料」: 当前的有效资料 + 自己设过什么 (清空昵称 / 恢复默认头像后会变成什么)."""

    user: SignedInUser
    nickname: str | None  # 自己设的昵称; None = 没设过, 显示的是 provider_name 或手机尾号
    provider_name: str | None  # GitHub / Google 带来的名字
    provider_image: str | None  # GitHub / Google 带来的头像地址
    custom_avatar: bool  # 自己上传过头像; False = 用的是登录方式带来的 (或者没有)


class NicknameUpdate(BaseModel):
    # 空字符串或 null = 不用自己的昵称了, 恢复成登录方式带来的名字
    nickname: str | None = Field(default=None, max_length=30)


class AiConsent(BaseModel):
    """用 AI 之前的同意 (记在账号上: 手机或电脑同意一次, 两边都算).
    version: 同意过的那一版说明 (客户端的 AI_CONSENT_VERSION, 在 packages/core); None = 还没同意过.
    说明变了 (比如换了模型服务商) 客户端把版本号加一, 旧版本就不算数, 所有人再同意一次."""

    version: str | None


class AiConsentUpdate(BaseModel):
    version: str = Field(min_length=1, max_length=20)
