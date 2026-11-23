"""登录接口: 只有 Next.js 服务端在登录那一刻调用 (和其他接口一样要服务间密钥, 但不需要 X-User-Id:
这时候还不知道是谁, 这几个接口就是来回答 "是谁" 的).

    POST /auth/oauth         GitHub / Google 授权成功 → 用户 id
    POST /auth/phone/code    给手机号发验证码
    POST /auth/phone/verify  核对验证码 → 用户 id
    POST /auth/app-codes     手机 / 桌面 App 的 GitHub / Google 登录: 网页 (已登录) 替 App 要一次性登录码
                             (要 X-User-Id: 是 "已经登录的这个人" 要码. 流程见 services/sessions.py)
    POST /auth/app-codes/redeem  桌面 App 的窗口拿登录码 + code_verifier 来登录网页: 网页服务端来兑换,
                             返回用户 (不发令牌: 桌面窗口里跑的是网页, 要的是网页的会话). 手机 App 换令牌走 /session/code
"""


from fastapi import APIRouter

from app.deps import CurrentUserId, Db, Sms
from app.models import (
    CodeExchange,
    OAuthSignIn,
    PhoneCodeRequest,
    PhoneCodeSent,
    PhoneSignIn,
    Resp,
    SignedInUser,
    SignInCode,
    SignInCodeRequest,
    error_response_doc,
    ok,
)
from app.services import auth as service
from app.services import sessions

router = APIRouter(prefix="/auth", tags=["auth"])




@router.post("/oauth")
async def sign_in_oauth(payload: OAuthSignIn, db: Db) -> Resp[SignedInUser]:
    return ok(
        await service.sign_in_oauth(
            db,
            payload.provider,
            payload.provider_account_id,
            name=payload.name,
            image=payload.image,
        )
    )


@router.post(
    "/phone/code",
    responses={
        422: error_response_doc("不是大陆手机号, 或短信服务说这个号码收不了"),
        429: error_response_doc("发得太频繁 (details.retry_after 秒后再试)"),
        503: error_response_doc("手机号登录没开, 或短信服务暂时不可用"),
    },
)
async def send_phone_code(payload: PhoneCodeRequest, db: Db, sms: Sms) -> Resp[PhoneCodeSent]:
    resend_after = await service.send_phone_code(db, sms, payload.phone, payload.client_ip)
    return ok(PhoneCodeSent(resend_after=resend_after))


@router.post(
    "/phone/verify",
    responses={
        401: error_response_doc("验证码不对或过期"),
        429: error_response_doc("核对次数太多"),
        503: error_response_doc("手机号登录没开, 或短信服务暂时不可用"),
    },
)
async def sign_in_phone(payload: PhoneSignIn, db: Db, sms: Sms) -> Resp[SignedInUser]:
    return ok(await service.sign_in_phone(db, sms, payload.phone, payload.code))


@router.post("/app-codes", status_code=201)
async def create_app_sign_in_code(
    payload: SignInCodeRequest, db: Db, user_id: CurrentUserId
) -> Resp[SignInCode]:
    code = await sessions.create_sign_in_code(db, user_id, payload.code_challenge)
    return ok(SignInCode(code=code))


@router.post(
    "/app-codes/redeem",
    responses={401: error_response_doc("登录码不对, 用过了, 过期了, 或 code_verifier 对不上")},
)
async def redeem_app_sign_in_code(payload: CodeExchange, db: Db) -> Resp[SignedInUser]:
    return ok(await sessions.redeem_sign_in_code(db, payload.code, payload.code_verifier))
