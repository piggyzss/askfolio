"""手机 App 的登录会话: 四种登录方式都换成同一种结果 (一对令牌), 以及续期, 退出.

    手机号      App ── 验证码 ──────────────────────────► 后端核对 → 令牌
    GitHub /    App ── 系统浏览器打开网页登录 → 网页要一个一次性登录码 → 跳回 App
    Google          ── 登录码 + code_verifier ─────────► 后端核对 → 令牌
    Apple       App ── iPhone 原生弹窗拿到 Apple 的身份令牌 ─► 后端验 Apple 的签名 → 令牌

令牌的规则 (两种令牌, 轮换, 作废整串) 见 app/modules/auth/services/tokens.py.

"第三方账号 / 手机号 → 我们的哪个用户" 和网页共用 auth/services/auth.py 的规则:
同一个人在网页和手机上用同一种方式登录, 是同一个用户, 看到同一份数据.
"""

import secrets
from datetime import UTC, datetime, timedelta

from app.core.config import Settings, get_settings
from app.core.db import Database
from app.core.errors import SessionExpiredError, SignInCodeInvalidError, TokenSignInUnavailableError
from app.modules.auth.clients.apple import AppleVerifier
from app.modules.auth.clients.sms import SmsVerifier
from app.modules.auth.repositories import accounts, refresh_tokens, sign_in_codes, users
from app.modules.auth.schemas import SignedInUser, TokenPair
from app.modules.auth.services import auth, tokens
from app.modules.auth.services.identity import signed_in as _signed_in

# 一次性登录码多久过期: 浏览器跳回 App, App 马上来换, 正常一两秒
SIGN_IN_CODE_TTL = timedelta(seconds=60)


def signing_secret(settings: Settings | None = None) -> str | None:
    """签访问令牌的密钥. 开发环境没配就用固定的开发密钥; 其他环境没配 = 令牌登录关闭 (None)."""
    s = settings or get_settings()
    # 留空 (.env 里写了 ASKFOLIO_TOKEN_SECRET= 没填值) 和没设一样: 不能拿空字符串当密钥签令牌
    if s.token_secret is not None and s.token_secret.get_secret_value():
        return s.token_secret.get_secret_value()
    return tokens.DEV_SECRET if s.environment == "development" else None


def _require_secret() -> str:
    secret = signing_secret()
    if secret is None:
        raise TokenSignInUnavailableError("token sign-in is not configured")
    return secret


async def _issue(db: Database, user: SignedInUser, *, family: str | None = None) -> TokenPair:
    """发一对新令牌. family 为空 = 新的一次登录; 续期时沿用旧令牌的 family."""
    secret = _require_secret()
    s = get_settings()
    now = datetime.now(UTC)
    ttl = timedelta(minutes=s.access_token_minutes)
    refresh = tokens.new_secret_token()
    # 走到这里的一定是手机 App (网页和桌面端写的是网页会话, 不发令牌): 记成「App 用户」.
    # 续期也走这里, 所以功能上线前就登录过 App 的人, 下次续期时自动补上
    await users.mark_app_user(db, user.id, now)
    await refresh_tokens.insert(
        db,
        tokens.token_hash(refresh),
        user_id=user.id,
        family=family or secrets.token_hex(12),
        expires_at=now + timedelta(days=s.refresh_token_days),
        now=now,
    )
    return TokenPair(
        access_token=tokens.create_access_token(user.id, secret=secret, now=now, ttl=ttl),
        refresh_token=refresh,
        expires_in=int(ttl.total_seconds()),
        user=user,
    )




async def current_user(db: Database, user_id: str) -> SignedInUser:
    profile = await users.get_profile(db, user_id)
    if profile is None:
        # 有效令牌, 但用户文档没了 (以后做 "删除账号" 时会出现): 当作登录失效
        raise SessionExpiredError("user no longer exists")
    return _signed_in(profile)


# ----------------------------------------------------------------------------- 四种登录


async def sign_in_phone(db: Database, sms: SmsVerifier, phone: str, code: str) -> TokenPair:
    _require_secret()  # 先检查, 免得核对掉验证码之后才发现发不了令牌
    return await _issue(db, await auth.sign_in_phone(db, sms, phone, code))


async def create_sign_in_code(db: Database, user_id: str, code_challenge: str) -> str:
    """网页 (已登录, 经过 Next.js 服务端) 替 App 要登录码. 返回登录码原文, 库里只存哈希."""
    code = tokens.new_secret_token()
    await sign_in_codes.insert(
        db,
        tokens.token_hash(code),
        user_id=user_id,
        code_challenge=code_challenge,
        expires_at=datetime.now(UTC) + SIGN_IN_CODE_TTL,
    )
    return code


async def redeem_sign_in_code(db: Database, code: str, code_verifier: str) -> SignedInUser:
    """核对一次性登录码 + code_verifier, 返回这个码代表的用户. 码只能用一次 (核对失败也作废).

    手机 App 换令牌 (exchange_sign_in_code) 和桌面 App 登录网页 (POST /auth/app-codes/redeem,
    由网页服务端调, 它拿用户去写网页的会话) 都走这里: 两端是同一套一次性码.
    """
    taken = await sign_in_codes.take(db, tokens.token_hash(code), datetime.now(UTC))
    if taken is None:
        raise SignInCodeInvalidError("sign-in code is wrong, used or expired")
    user_id, challenge = taken
    if not tokens.pkce_matches(code_verifier, challenge):
        raise SignInCodeInvalidError("code_verifier doesn't match")
    return await current_user(db, user_id)


async def exchange_sign_in_code(db: Database, code: str, code_verifier: str) -> TokenPair:
    _require_secret()
    return await _issue(db, await redeem_sign_in_code(db, code, code_verifier))


async def sign_in_apple(
    db: Database, verifier: AppleVerifier, identity_token: str, nonce: str, name: str | None
) -> TokenPair:
    _require_secret()
    apple_id = await verifier.verify(identity_token, nonce)
    now = datetime.now(UTC)
    user_id = await accounts.find_user_id(db, "apple", apple_id)
    if user_id is None:
        # 新用户的 id 是随机的, 和手机号用户一样 (理由见 auth/repositories/users.py)
        user_id = await accounts.link(db, "apple", apple_id, f"u_{secrets.token_hex(8)}", now)
    profile = await users.ensure_apple_user(db, user_id, name=name, now=now)
    return await _issue(db, _signed_in(profile))


# ----------------------------------------------------------------------------- 续期, 退出


async def refresh(db: Database, refresh_token: str) -> TokenPair:
    """用刷新令牌换一对新的 (旧的作废). 拿已经用过的来换 = 被偷了, 整串作废."""
    _require_secret()
    hashed = tokens.token_hash(refresh_token)
    used = await refresh_tokens.use(db, hashed, datetime.now(UTC))
    if used is None:
        family = await refresh_tokens.family_of_used(db, hashed)
        if family is not None:
            # 同一个令牌出现了两次: 一份在用户手里, 一份在别人手里, 分不清谁是谁, 两边都踢下线
            await refresh_tokens.revoke_family(db, family)
        raise SessionExpiredError("refresh token is invalid, expired or already used")
    user_id, family = used
    return await _issue(db, await current_user(db, user_id), family=family)


async def sign_out(db: Database, refresh_token: str) -> None:
    """退出登录: 这次登录的整串刷新令牌删掉. 访问令牌收不回, 最多再用 15 分钟 (App 自己会扔掉).

    令牌不对也不报错: 退出的结果都一样 (这个令牌不能再用了).
    """
    family = await refresh_tokens.family_of(db, tokens.token_hash(refresh_token))
    if family is not None:
        await refresh_tokens.revoke_family(db, family)
