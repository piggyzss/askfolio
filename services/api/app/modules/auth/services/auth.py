"""登录: 第三方账号 / 手机号 → 我们自己的用户.

登录本身 (OAuth 跳转, 会话 cookie) 仍在 Next.js 的 Auth.js 里. 后端只在登录那一刻被问一次:
"这个 GitHub 账号 / 这个手机号, 是我们的哪个用户?" 找不到就建一个, 返回用户 id.
Auth.js 把它写进会话, 之后每个请求的 X-User-Id 都是它.

手机号登录多两步: 先发验证码, 再核对. 短信按条收费, 所以发码要限次数 (_SEND_LIMITS),
核对也要限次数 (6 位数字, 不限的话可以一个个试).
"""

import hashlib
import secrets
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from app.core.db import Database
from app.core.errors import DomainError, PhoneCodeInvalidError, PhoneCodeTooFrequentError
from app.modules.auth.clients.sms import RESEND_SECONDS, SmsVerifier
from app.modules.auth.repositories import accounts, users
from app.modules.auth.schemas import SignedInUser
from app.modules.auth.services.identity import signed_in as _signed_in
from app.modules.settings import api as settings

# ----------------------------------------------------------------------------- GitHub / Google


async def sign_in_oauth(
    db: Database, provider: str, account_id: str, *, name: str | None, image: str | None
) -> SignedInUser:
    now = datetime.now(UTC)
    user_id = await accounts.find_user_id(db, provider, account_id)
    if user_id is None:
        # 第一次用这个账号登录. id 沿用以前的拼法 ("github:12345"): 接手机号登录之前的老用户,
        # 数据都挂在这个 id 下, 他们第一次走到这里时补上 accounts 记录, 数据原样还在
        user_id = await accounts.link(db, provider, account_id, f"{provider}:{account_id}", now)
    return _signed_in(await users.save_oauth_profile(db, user_id, name=name, image=image, now=now))


# ----------------------------------------------------------------------------- 手机号


@dataclass(frozen=True)
class _Limit:
    scope: str  # 计数器按什么分: phone / ip / all (全平台)
    per_day: int


# 每天最多发多少条. 同一个号码两次之间至少隔 RESEND_SECONDS, 由短信服务自己限制 (阿里云的 Interval)
_SEND_LIMITS = (_Limit("phone", 10), _Limit("ip", 30), _Limit("all", 1000))
# 同一个号码每小时最多核对几次验证码
CHECK_LIMIT_PER_HOUR = 10


def _phone_key(phone: str) -> str:
    """计数器的 key 里不放明文号码: 额度集合会被各种排查翻看, 用哈希一样能区分号码."""
    return hashlib.sha256(phone.encode()).hexdigest()[:16]


async def send_phone_code(db: Database, sms: SmsVerifier, phone: str, client_ip: str | None) -> int:
    """发一条验证码, 返回多少秒后才能再发. 超过任何一项每日上限都不发."""
    now = datetime.now(UTC)
    day = now.date().isoformat()
    expires = now + timedelta(days=2)
    who = {"phone": _phone_key(phone), "ip": client_ip, "all": "*"}
    consumed: list[str] = []
    for limit in _SEND_LIMITS:
        if who[limit.scope] is None:
            continue  # 拿不到 IP 就不按 IP 限
        key = f"sms:{limit.scope}:{who[limit.scope]}:{day}"
        if not await settings.try_consume_quota(db, key, limit.per_day, expires):
            await _refund(db, consumed)
            tomorrow = datetime.combine(now.date() + timedelta(days=1), datetime.min.time(), UTC)
            raise PhoneCodeTooFrequentError(
                f"daily SMS limit reached ({limit.scope})",
                details={"retry_after": int((tomorrow - now).total_seconds())},
            )
        consumed.append(key)
    try:
        await sms.send_code(phone)
    except DomainError:
        await _refund(db, consumed)  # 没发出去的不算
        raise
    return RESEND_SECONDS


async def _refund(db: Database, keys: list[str]) -> None:
    for key in keys:
        await settings.refund_quota(db, key)


async def verify_phone_code(db: Database, sms: SmsVerifier, phone: str, code: str) -> None:
    """核对验证码 (限次数). 登录和「绑定手机号」都走这里. 不对 → PhoneCodeInvalidError."""
    now = datetime.now(UTC)
    hour = now.strftime("%Y-%m-%dT%H")
    key = f"sms:check:{_phone_key(phone)}:{hour}"
    if not await settings.try_consume_quota(db, key, CHECK_LIMIT_PER_HOUR, now + timedelta(days=1)):
        next_hour = now.replace(minute=0, second=0, microsecond=0) + timedelta(hours=1)
        raise PhoneCodeTooFrequentError(
            "too many attempts", details={"retry_after": int((next_hour - now).total_seconds())}
        )
    if not await sms.check_code(phone, code):
        raise PhoneCodeInvalidError("wrong or expired code")


async def sign_in_phone(db: Database, sms: SmsVerifier, phone: str, code: str) -> SignedInUser:
    await verify_phone_code(db, sms, phone, code)
    now = datetime.now(UTC)
    user_id = await accounts.find_user_id(db, "phone", phone)
    if user_id is None:
        # 新用户: id 是随机的, 不用手机号拼 (理由见 auth/repositories/users.py)
        user_id = await accounts.link(db, "phone", phone, f"u_{secrets.token_hex(8)}", now)
    profile = await users.ensure_phone_user(db, user_id, phone_last4=phone[-4:], now=now)
    return _signed_in(profile)
