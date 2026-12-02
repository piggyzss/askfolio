"""手机 App 的登录接口 (Day 15). App 直接调, **不需要服务间密钥** (密钥不能放进 App).

    POST /session/phone/code   发验证码
    POST /session/phone        手机号 + 验证码 → 令牌
    POST /session/code         网页交回来的一次性登录码 + code_verifier → 令牌 (GitHub / Google)
    POST /session/apple        Apple 的身份令牌 → 令牌
    POST /session/refresh      刷新令牌 → 一对新令牌
    POST /session/sign-out     退出登录 (作废这次登录的刷新令牌)

    GET    /me                 当前用户 (带访问令牌; 网页那条路也能用)
    DELETE /me                 注销账号: 删掉这个用户的全部数据 (两条路都能用)
    POST /qr/{id}/scan         扫码登录网页: App 扫到了网页的二维码, 返回网页的设备 (给确认页看)
    POST /qr/{id}/approve      App 里点了确认: 网页以这个人登录
    POST /qr/{id}/reject       App 里点了「不是我」
    GET    /me/sign-in-methods                 账号上挂着的登录方式 (账号绑定, auth/services/methods.py)
    POST   /me/sign-in-methods/phone/code      绑定手机号: 发验证码
    POST   /me/sign-in-methods/phone           绑定手机号: 核对验证码, 挂上
    POST   /me/sign-in-methods/oauth           绑定 GitHub / Google: 网页授权完, 网页服务端来挂 (只给 Next.js)
    DELETE /me/sign-in-methods/{provider}      解绑 (至少留一种)
    GET    /me/access-tokens                   个人访问令牌 (给 Claude Code / Cursor 通过 MCP 连接用)
    POST   /me/access-tokens                   生成一个 (原文只在这次返回). 看和生成只给 App 用户
    DELETE /me/access-tokens/{id}              撤销 (谁都能撤销)
                               三个都只能由 App 调 (带访问令牌), 流程见 auth/services/qr.py

和网页登录用的 /auth/* (app/modules/auth/router_auth.py) 分开: 那几个接口相信调用方说的
"这个 GitHub 账号登录了", 只能给 Next.js 用 (要服务间密钥). 这里每一种都由后端自己核实:
验证码自己核对, 登录码自己发的, Apple 的令牌自己验签名.
"""

from typing import Annotated, Any

from fastapi import APIRouter, Depends, status

from app.core.config import get_settings
from app.core.errors import (
    AccessTokenRequiresAppError,
    AppleSignInUnavailableError,
    AppRequiredError,
    WebOnlyError,
)
from app.core.schemas import Resp, error_response_doc, ok
from app.deps import ClientIp, CurrentUserId, Db, FromApp, Sms
from app.modules.auth.clients.apple import AppleVerifier, JwksAppleVerifier
from app.modules.auth.schemas import (
    AccessToken,
    AccessTokenCreate,
    AccessTokenCreated,
    AppleSignIn,
    AppPhoneCodeRequest,
    BindOAuth,
    BindPhone,
    BindPhoneCode,
    CodeExchange,
    PhoneCodeSent,
    PhoneSignIn,
    QrLoginScan,
    RefreshRequest,
    SignedInUser,
    SignInMethod,
    TokenPair,
)
from app.modules.auth.services import access_tokens, account, auth, methods, qr
from app.modules.auth.services import sessions as service
from app.modules.auth.services.app_access import app_unlocked

router = APIRouter(prefix="/session", tags=["session"])
me = APIRouter(tags=["session"])

_verifier: JwksAppleVerifier | None = None


def get_apple_verifier() -> AppleVerifier:
    """FastAPI 依赖. 没配 apple_client_ids = Apple 登录关闭. 测试里换成用自己密钥的假实现."""
    global _verifier
    client_ids = get_settings().apple_client_ids
    if not client_ids:
        raise AppleSignInUnavailableError("Apple sign-in is not configured")
    if _verifier is None:
        _verifier = JwksAppleVerifier(client_ids)  # 公钥缓存在它里面, 所以只建一个
    return _verifier


Apple = Annotated[AppleVerifier, Depends(get_apple_verifier)]

_UNAVAILABLE = error_response_doc("令牌登录没开 (线上没配 token_secret)")


@router.post(
    "/phone/code",
    responses={
        422: error_response_doc("不是大陆手机号, 或短信服务说这个号码收不了"),
        429: error_response_doc("发得太频繁 (details.retry_after 秒后再试)"),
        503: error_response_doc("手机号登录没开, 或短信服务暂时不可用"),
    },
)
async def send_phone_code(
    payload: AppPhoneCodeRequest, db: Db, sms: Sms, client_ip: ClientIp
) -> Resp[PhoneCodeSent]:
    # 按 IP 限次数: App 直接连后端, IP 从请求本身取 (怎么取才不会被伪造见 deps.client_ip)
    resend_after = await auth.send_phone_code(db, sms, payload.phone, client_ip)
    return ok(PhoneCodeSent(resend_after=resend_after))


@router.post(
    "/phone",
    responses={
        401: error_response_doc("验证码不对或过期"),
        429: error_response_doc("核对次数太多"),
        503: error_response_doc("手机号登录 / 令牌登录没开, 或短信服务暂时不可用"),
    },
)
async def sign_in_phone(payload: PhoneSignIn, db: Db, sms: Sms) -> Resp[TokenPair]:
    return ok(await service.sign_in_phone(db, sms, payload.phone, payload.code))


@router.post(
    "/code",
    responses={
        401: error_response_doc("登录码不对, 用过了, 过期了, 或 code_verifier 对不上"),
        503: _UNAVAILABLE,
    },
)
async def exchange_code(payload: CodeExchange, db: Db) -> Resp[TokenPair]:
    return ok(await service.exchange_sign_in_code(db, payload.code, payload.code_verifier))


@router.post(
    "/apple",
    responses={
        401: error_response_doc("Apple 的身份令牌验不过"),
        503: error_response_doc("Apple 登录 / 令牌登录没开, 或暂时取不到 Apple 的公钥"),
    },
)
async def sign_in_apple(payload: AppleSignIn, db: Db, apple: Apple) -> Resp[TokenPair]:
    return ok(
        await service.sign_in_apple(db, apple, payload.identity_token, payload.nonce, payload.name)
    )


@router.post(
    "/refresh",
    responses={401: error_response_doc("刷新令牌不能用了, 要重新登录"), 503: _UNAVAILABLE},
)
async def refresh(payload: RefreshRequest, db: Db) -> Resp[TokenPair]:
    return ok(await service.refresh(db, payload.refresh_token))


@router.post("/sign-out", status_code=status.HTTP_204_NO_CONTENT)
async def sign_out(payload: RefreshRequest, db: Db) -> None:
    await service.sign_out(db, payload.refresh_token)


@me.get("/me", responses={401: error_response_doc("没登录, 或访问令牌过期 (先续期)")})
async def get_me(db: Db, user_id: CurrentUserId) -> Resp[SignedInUser]:
    return ok(await service.current_user(db, user_id))


@me.delete("/me", status_code=status.HTTP_204_NO_CONTENT)
async def delete_me(db: Db, user_id: CurrentUserId) -> None:
    await account.delete_account(db, user_id)


# ----------------------------------------------------------------------------- 扫码登录网页 (App 这一侧)

_QR_ERRORS: dict[int | str, dict[str, Any]] = {
    403: error_response_doc("只能在手机 App 里操作"),
    404: error_response_doc("二维码不存在, 过期了, 或者已经确认 / 取消过"),
}


def _require_app(from_app: bool) -> None:
    # 网页 (Next.js) 那条路不能确认扫码: 否则「登录网页」就绕开了 App
    if not from_app:
        raise AppRequiredError("QR sign-in can only be confirmed in the app")


@me.post("/qr/{qr_id}/scan", responses=_QR_ERRORS)
async def scan_qr_login(qr_id: str, db: Db, from_app: FromApp) -> Resp[QrLoginScan]:
    _require_app(from_app)
    return ok(QrLoginScan(device=await qr.scan(db, qr_id)))


@me.post("/qr/{qr_id}/approve", status_code=status.HTTP_204_NO_CONTENT, responses=_QR_ERRORS)
async def approve_qr_login(qr_id: str, db: Db, user_id: CurrentUserId, from_app: FromApp) -> None:
    _require_app(from_app)
    await qr.approve(db, qr_id, user_id)


@me.post("/qr/{qr_id}/reject", status_code=status.HTTP_204_NO_CONTENT, responses=_QR_ERRORS)
async def reject_qr_login(qr_id: str, db: Db, from_app: FromApp) -> None:
    _require_app(from_app)
    await qr.reject(db, qr_id)


# ----------------------------------------------------------------------------- 账号绑定

_METHOD_ERRORS: dict[int | str, dict[str, Any]] = {
    409: error_response_doc("这种登录方式属于另一个有数据的账号 / 已经绑了一个 / 只剩这一种不能解绑"),
}


@me.get("/me/sign-in-methods")
async def list_sign_in_methods(db: Db, user_id: CurrentUserId) -> Resp[list[SignInMethod]]:
    return ok(await methods.list_methods(db, user_id))


@me.post(
    "/me/sign-in-methods/phone/code",
    responses={429: error_response_doc("发得太频繁"), 503: error_response_doc("短信服务不可用")},
)
async def send_bind_phone_code(
    payload: BindPhoneCode,
    db: Db,
    sms: Sms,
    user_id: CurrentUserId,
    from_app: FromApp,
    client_ip: ClientIp,
) -> Resp[PhoneCodeSent]:
    # 和登录发码同一套限次数. 手机 App 直接连后端: IP 从请求本身取.
    # 网页经 Next.js 转过来: 连接的来源是 Vercel 的服务器 (所有网页用户共用几个), 要用 Next.js 转过来的
    # 浏览器 IP (payload.client_ip, 和网页登录的 /auth/phone/code 一样); App 自己报的不信
    ip = client_ip if from_app else (payload.client_ip or client_ip)
    resend_after = await auth.send_phone_code(db, sms, payload.phone, ip)
    return ok(PhoneCodeSent(resend_after=resend_after))


@me.post(
    "/me/sign-in-methods/phone",
    responses={**_METHOD_ERRORS, 401: error_response_doc("验证码不对或过期")},
)
async def bind_phone(
    payload: BindPhone, db: Db, sms: Sms, user_id: CurrentUserId
) -> Resp[list[SignInMethod]]:
    return ok(await methods.bind_phone(db, sms, user_id, payload.phone, payload.code))


@me.post(
    "/me/sign-in-methods/oauth",
    responses={**_METHOD_ERRORS, 403: error_response_doc("只能由网页发起")},
)
async def bind_oauth(
    payload: BindOAuth, db: Db, user_id: CurrentUserId, from_app: FromApp
) -> Resp[list[SignInMethod]]:
    # 相信调用方说的「这个 GitHub 账号是他的」: 只有 Next.js (带服务间密钥) 能这么说, App 不行
    if from_app:
        raise WebOnlyError("GitHub / Google can only be linked from the web")
    return ok(await methods.bind_oauth(db, user_id, payload.provider, payload.provider_account_id))


@me.delete("/me/sign-in-methods/{provider}", responses=_METHOD_ERRORS)
async def unbind(
    provider: str, db: Db, user_id: CurrentUserId
) -> Resp[list[SignInMethod]]:
    return ok(await methods.unbind(db, user_id, provider))


# ----------------------------------------------------------------------------- 个人访问令牌 (MCP)


async def require_app_user_for_tokens(db: Db, user_id: CurrentUserId, from_app: FromApp) -> None:
    """连接 AI 工具只给 App 用户 (买过 App), 口径和网页版的 Learn 一样 (services/app_access.py).

    只管看和生成; 撤销不加这道门: 不管什么情况, 用户都要能把令牌收回来.
    /mcp 那边也会再查一次 (app/mcp/server.py): 门加上之前生成的令牌, 光靠这里挡不住.
    """
    if not await app_unlocked(db, user_id, from_app=from_app):
        raise AccessTokenRequiresAppError(
            "Connecting AI tools is for Askfolio app users; sign in once in the app"
        )


_TOKENS_LOCKED: dict[int | str, dict[str, Any]] = {
    403: error_response_doc("连接 AI 工具只给在手机 App 里登录过的用户"),
}


@me.get(
    "/me/access-tokens",
    dependencies=[Depends(require_app_user_for_tokens)],
    responses=_TOKENS_LOCKED,
)
async def list_access_tokens(db: Db, user_id: CurrentUserId) -> Resp[list[AccessToken]]:
    return ok(await access_tokens.list_tokens(db, user_id))


@me.post(
    "/me/access-tokens",
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_app_user_for_tokens)],
    responses={**_TOKENS_LOCKED, 429: error_response_doc("令牌太多了, 先撤销旧的")},
)
async def create_access_token(
    payload: AccessTokenCreate, db: Db, user_id: CurrentUserId
) -> Resp[AccessTokenCreated]:
    return ok(await access_tokens.create(db, user_id, payload.name))


@me.delete("/me/access-tokens/{token_id}", status_code=status.HTTP_204_NO_CONTENT)
async def revoke_access_token(token_id: str, db: Db, user_id: CurrentUserId) -> None:
    await access_tokens.revoke(db, user_id, token_id)

