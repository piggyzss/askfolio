"""登录: 第三方账号 / 手机号 → 我们自己的用户.

登录本身 (OAuth 跳转, 会话 cookie) 仍在 Next.js 的 Auth.js 里. 后端只在登录那一刻被问一次:
"这个 GitHub 账号 / 这个手机号, 是我们的哪个用户?" 找不到就建一个, 返回用户 id.
Auth.js 把它写进会话, 之后每个请求的 X-User-Id 都是它.

手机号登录多两步: 先发验证码, 再核对. 短信按条收费, 所以发码要限次数 (_send_limits),
核对也要限次数 (6 位数字, 不限的话可以一个个试).
"""

import hashlib
import secrets
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from app.core.config import get_settings
from app.core.db import Database
from app.core.errors import DomainError, PhoneCodeInvalidError, PhoneCodeTooFrequentError
from app.core.logs import LogEvent, log_event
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
    scope: str  # 计数器按什么分: phone / ip / prefix (号段) / all (全平台)
    window: str  # hour / day (UTC)
    limit: int


def _send_limits() -> tuple[_Limit, ...]:
    """发验证码的几道上限 (数值在 config 里, 说明也在那里). 每次现读设置 (测试里会改).

    顺序有讲究: 先查 "这个人" 的 (号码, IP, 号段), 最后才查全平台的.
    反过来的话, 一个被拦下的刷子每次请求都先占掉一个全平台名额, 正常用户就被他挤掉了.
    (占了以后被后面的拦下, 前面占的会退回去, 但同一时刻的并发请求仍然会被挤掉.)
    """
    s = get_settings()
    return (
        _Limit("phone", "day", s.sms_per_phone_per_day),
        _Limit("ip", "hour", s.sms_per_ip_per_hour),
        _Limit("ip", "day", s.sms_per_ip_per_day),
        _Limit("prefix", "day", s.sms_per_prefix_per_day),
        _Limit("all", "hour", s.sms_per_hour),
        _Limit("all", "day", s.sms_per_day),
    )


# 同一个号码每小时最多核对几次验证码
CHECK_LIMIT_PER_HOUR = 10


def _phone_key(phone: str) -> str:
    """计数器的 key 里不放明文号码: 额度集合会被各种排查翻看, 用哈希一样能区分号码."""
    return hashlib.sha256(phone.encode()).hexdigest()[:16]


def _window(now: datetime, window: str) -> tuple[str, datetime]:
    """这一个时间窗的名字 (写进计数器的 key) 和它结束的时刻 (告诉前端多久以后再试)."""
    if window == "hour":
        start = now.replace(minute=0, second=0, microsecond=0)
        return start.strftime("%Y-%m-%dT%H"), start + timedelta(hours=1)
    start = datetime.combine(now.date(), datetime.min.time(), UTC)
    return now.date().isoformat(), start + timedelta(days=1)


async def send_phone_code(db: Database, sms: SmsVerifier, phone: str, client_ip: str | None) -> int:
    """发一条验证码, 返回多少秒后才能再发. 超过任何一道上限都不发 (PhoneCodeTooFrequentError).

    号段 = 前 7 位: 只收大陆手机号 (schemas._normalize_phone), 所以不需要再按国家分.
    """
    now = datetime.now(UTC)
    expires = now + timedelta(days=2)
    who = {"phone": _phone_key(phone), "ip": client_ip, "prefix": phone[:7], "all": "*"}
    consumed: list[str] = []
    for limit in _send_limits():
        if who[limit.scope] is None:
            continue  # 拿不到 IP 就不按 IP 限
        name, ends = _window(now, limit.window)
        # 按天的 key 沿用以前的格式 (sms:phone:<哈希>:<日期>), 上线时当天已经数过的不会清零
        scope = limit.scope if limit.window == "day" else f"{limit.scope}-hour"
        key = f"sms:{scope}:{who[limit.scope]}:{name}"
        if not await settings.try_consume_quota(db, key, limit.limit, expires):
            await _refund(db, consumed)
            await _report_limit(db, limit, name, now)
            raise PhoneCodeTooFrequentError(
                f"SMS limit reached ({limit.scope} per {limit.window})",
                details={"retry_after": int((ends - now).total_seconds())},
            )
        consumed.append(key)
    try:
        await sms.send_code(phone)
    except DomainError:
        await _refund(db, consumed)  # 没发出去的不算
        raise
    return RESEND_SECONDS


async def _report_limit(db: Database, limit: _Limit, window: str, now: datetime) -> None:
    """被拦下时记日志. 全平台的上限到了多半是被刷了: 报警告 (Sentry 可以按它报警),
    但一个时间窗只报一次 - 被刷的时候每秒几十次请求, 每次都报会把报警淹没."""
    if limit.scope != "all":
        log_event(LogEvent.SMS_LIMIT_HIT, scope=limit.scope, window=limit.window)
        return
    alert = f"sms:alert:{limit.window}:{window}"
    if await settings.try_consume_quota(db, alert, 1, now + timedelta(days=2)):
        log_event(LogEvent.SMS_GLOBAL_CAP_HIT, window=limit.window, limit=limit.limit)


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
