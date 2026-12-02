"""登录和会话的请求 / 响应模型."""

import re
from dataclasses import dataclass
from datetime import datetime
from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, Field

# - 登录 (Next.js 服务端在登录那一刻调用, 见 app/modules/auth/router_auth.py) -


def _normalize_phone(value: str) -> str:
    """规整成 11 位大陆手机号: 去掉空格, 横线, 前面的 +86 / 86. 不是手机号就报错 (→ 422).

    "+86 138-0013-8000" 和 "13800138000" 是同一个号码, 要变成同一个字符串,
    否则同一个人会因为输入格式不同, 登录成两个账号.
    """
    digits = re.sub(r"[\s-]", "", value)
    digits = re.sub(r"^(\+?86)(?=1\d{10}$)", "", digits)
    if not re.fullmatch(r"1[3-9]\d{9}", digits):
        raise ValueError("not a mainland China mobile number")
    return digits


PhoneNumber = Annotated[str, Field(max_length=20), AfterValidator(_normalize_phone)]


class OAuthSignIn(BaseModel):
    """GitHub / Google 登录成功后, 告诉后端 "这个第三方账号登录了", 换回我们的用户 id.

    不传邮箱: 我们不存邮箱 (见 app/modules/auth/repositories/users.py).
    """

    provider: Literal["github", "google"]
    provider_account_id: str = Field(min_length=1, max_length=100)
    name: str | None = Field(default=None, max_length=200)
    image: str | None = Field(default=None, max_length=1000)


class PhoneCodeRequest(BaseModel):
    phone: PhoneNumber
    # 发起请求的浏览器 IP (Next.js 从请求头里取了转过来): 按 IP 限制发送次数. 拿不到就不限
    client_ip: str | None = Field(default=None, max_length=64)


class PhoneCodeSent(BaseModel):
    resend_after: int  # 多少秒后才能再发 (前端倒计时)


class PhoneSignIn(BaseModel):
    phone: PhoneNumber
    code: str = Field(pattern=r"^\d{4,8}$")


class Avatar(BaseModel):
    """头像有两种 (都没有时接口返回 null, 界面画默认头像):
    url     GitHub / Google 带来的图片地址
    upload  自己上传的图片. 图片从 GET /me/profile/avatar 取, version 每换一次加一 (拼进地址, 避开缓存)
    """

    kind: Literal["url", "upload"]
    url: str | None = None
    version: int | None = None


class SignedInUser(BaseModel):
    """登录换回来的用户: id 写进登录会话, 之后每个请求的 X-User-Id 都是它.
    name / avatar 是 "有效" 的: 自己设过昵称 / 头像就是自己设的, 没设过是登录方式带来的."""

    id: str
    name: str | None
    avatar: Avatar | None = None
    # 手机号用户没有名字时, 界面显示 "用户 8000" 这种 (尾号); 其他用户是 None
    phone_last4: str | None = None


# - 手机 App 的令牌登录 (Day 15, 见 app/modules/auth/services/tokens.py 和 app/modules/auth/router_sessions.py) -

# PKCE 的两样东西的格式 (RFC 7636): verifier 是 43-128 个 "不用转义的 URL 字符",
# challenge 是 sha256 的 base64url (固定 43 个字符)
CodeVerifier = Annotated[str, Field(pattern=r"^[A-Za-z0-9\-._~]{43,128}$")]


CodeChallenge = Annotated[str, Field(pattern=r"^[A-Za-z0-9\-_]{43}$")]


class AppPhoneCodeRequest(BaseModel):
    """App 直接请求发验证码. 没有 client_ip 字段: IP 由后端从请求本身取 (App 自己报的不可信)."""

    phone: PhoneNumber


class SignInCodeRequest(BaseModel):
    """网页 (已经登录) 替手机 App 要一个一次性登录码, 绑定 App 发起时给的 code_challenge."""

    code_challenge: CodeChallenge


class SignInCode(BaseModel):
    code: str


class CodeExchange(BaseModel):
    """App 拿网页交回来的登录码 + 自己留着的 code_verifier 换令牌."""

    code: str = Field(min_length=1, max_length=200)
    code_verifier: CodeVerifier


class AccessTokenUsage(BaseModel):
    """一个令牌最近 7 天 (今天和前 6 天, 按 UTC) 调了几次工具. by_tool 按次数从多到少排, 没调过的工具不出现.
    stars: 这些调用花了几颗星星 (每 10 次 1 颗, 记在扣星星的那一次所在的令牌上; 星星关着时是 0)."""

    total: int
    by_tool: dict[str, int]
    stars: int = 0


class AccessToken(BaseModel):
    """一个个人访问令牌 (列表里显示的). 令牌原文只在生成时给一次, 这里没有."""

    id: str
    name: str
    prefix: str  # 令牌开头几个字符, 认出是哪一个
    created_at: datetime
    last_used_at: datetime | None
    usage_7d: AccessTokenUsage


@dataclass(frozen=True)
class TokenCaller:
    """MCP 请求里的令牌是谁的: 令牌 id (限流和用量按它记) + 用户 id (查谁的知识库)."""

    token_id: str
    user_id: str


@dataclass(frozen=True)
class CallRefused:
    """一次工具调用被限流挡下: 撞的是哪道闸、上限几次、多少秒后重置 (MCP 那边拼成给客户端模型看的话).

    limit: token_minute = 这个令牌每分钟, token_day = 这个令牌每天, user_day = 这个人所有令牌每天 (星星关着时),
    stars = 星星不够 (开着星星时; max_calls 是几次调用花 1 颗).
    """

    limit: Literal["token_minute", "token_day", "user_day", "stars"]
    max_calls: int
    retry_after_seconds: int


class AccessTokenCreate(BaseModel):
    name: str = Field(min_length=1, max_length=60)


class AccessTokenCreated(BaseModel):
    """刚生成: token 是原文, 只这一次能看到."""

    token: str
    item: AccessToken


class SignInMethod(BaseModel):
    """账号上挂着的一种登录方式 (设置页「登录方式」). label: 手机号的尾号, 其他为空 (界面按 provider 显示名字)."""

    provider: Literal["github", "google", "phone", "apple"]
    label: str
    created_at: datetime


class BindPhoneCode(BaseModel):
    phone: PhoneNumber
    # 网页 (Next.js 服务端) 转过来的浏览器 IP, 按 IP 限发短信用; 手机 App 发来的请求忽略这个字段
    client_ip: str | None = Field(default=None, max_length=64)


class BindPhone(BaseModel):
    phone: PhoneNumber
    code: str = Field(min_length=4, max_length=10)


class BindOAuth(BaseModel):
    """网页授权完 GitHub / Google 后, 网页服务端来挂到当前用户名下 (只给 Next.js)."""

    provider: Literal["github", "google"]
    provider_account_id: str = Field(min_length=1, max_length=200)


class QrLoginCreate(BaseModel):
    """网页登录页要一个扫码登录的二维码. code_verifier 留在浏览器里, 这里只给它的哈希."""

    code_challenge: CodeChallenge
    # 给 App 的确认页看的设备描述 (「Chrome · macOS」), 由网页服务端按 User-Agent 写
    device: str = Field(min_length=1, max_length=80)


class QrLogin(BaseModel):
    id: str
    expires_in: int  # 秒


class QrLoginStatus(BaseModel):
    """pending 等扫码 / scanned 已扫, 等手机上确认 / approved 已确认 (带 code) / rejected 手机上取消了 / expired."""

    status: Literal["pending", "scanned", "approved", "rejected", "expired"]
    code: str | None = None  # 一次性登录码, 拿它 + code_verifier 去 /auth/app-codes/redeem


class QrLoginScan(BaseModel):
    """App 扫到二维码后, 确认页要显示的内容."""

    device: str


class AppleSignIn(BaseModel):
    identity_token: str = Field(min_length=1, max_length=10_000)
    # App 发起时生成的随机串原文 (交给 Apple 的是它的 sha256), 见 app/modules/auth/clients/apple.py
    nonce: str = Field(min_length=16, max_length=200)
    # 只有第一次授权时 iPhone 才给名字, 之后是 None
    name: str | None = Field(default=None, max_length=200)


class RefreshRequest(BaseModel):
    refresh_token: str = Field(min_length=1, max_length=200)


class TokenPair(BaseModel):
    """登录 / 续期的结果. App 把两个令牌存进系统的安全存储 (iOS 钥匙串 / 安卓 Keystore)."""

    access_token: str
    refresh_token: str
    # 访问令牌还有多少秒过期. App 可以提前续, 也可以等收到 4010502 再续
    expires_in: int
    token_type: Literal["Bearer"] = "Bearer"
    user: SignedInUser
