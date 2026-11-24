"""手机 App 的登录接口 (Day 15). App 直接调, **不需要服务间密钥** (密钥不能放进 App).

    POST /session/phone/code   发验证码
    POST /session/phone        手机号 + 验证码 → 令牌
    POST /session/code         网页交回来的一次性登录码 + code_verifier → 令牌 (GitHub / Google)
    POST /session/apple        Apple 的身份令牌 → 令牌
    POST /session/refresh      刷新令牌 → 一对新令牌
    POST /session/sign-out     退出登录 (作废这次登录的刷新令牌)

    GET    /me                 当前用户 (带访问令牌; 网页那条路也能用)
    DELETE /me                 注销账号: 删掉这个用户的全部数据 (两条路都能用)

和网页登录用的 /auth/* (app/routers/auth.py) 分开: 那几个接口相信调用方说的
"这个 GitHub 账号登录了", 只能给 Next.js 用 (要服务间密钥). 这里每一种都由后端自己核实:
验证码自己核对, 登录码自己发的, Apple 的令牌自己验签名.
"""

from typing import Annotated

from fastapi import APIRouter, Depends, Request, status

from app.apple import AppleVerifier, JwksAppleVerifier
from app.config import get_settings
from app.deps import CurrentUserId, Db, Sms
from app.errors import AppleSignInUnavailableError
from app.models import (
    AppleSignIn,
    AppPhoneCodeRequest,
    CodeExchange,
    PhoneCodeSent,
    PhoneSignIn,
    RefreshRequest,
    Resp,
    SignedInUser,
    TokenPair,
    error_response_doc,
    ok,
)
from app.services import account, auth
from app.services import sessions as service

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
    payload: AppPhoneCodeRequest, request: Request, db: Db, sms: Sms
) -> Resp[PhoneCodeSent]:
    # 按 IP 限次数用的是连接的来源地址. 线上 uvicorn 开了 --proxy-headers,
    # 这里是平台代理转过来的客户端地址 (见 Dockerfile)
    client_ip = request.client.host if request.client else None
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
