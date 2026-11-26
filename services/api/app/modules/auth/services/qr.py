"""扫码登录网页: 用已经登录的手机 App 扫网页登录页上的二维码, 网页就以这个人的身份登录.

    浏览器                      后端                          App
      │ 要一个二维码 (code_challenge)│                              │
      │ ──────────────────────────► │ qr: pending, 2 分钟           │
      │ ◄──── qr id ─────────────── │                              │
      │ 画二维码, 每隔一两秒问状态     │                              │
      │                             │ ◄──── 扫码 (scanned) ──────── │
      │                             │ ◄──── 确认 (approved) ─────── │ 带 App 的访问令牌
      │ ◄─ approved + 一次性登录码 ── │                              │
      │ 登录码 + code_verifier 兑换 → 网页会话 (和桌面端同一个接口 /auth/app-codes/redeem)

为什么安全:
  - 二维码里只有 qr id. 别人看到二维码、拿到登录码也没用: 兑换要 code_verifier, 它只在发起的那个浏览器里.
  - 有一种骗局防不住技术手段, 只能靠确认页: 骗子把自己网页上的二维码发给你, 骗你扫码确认,
    他就登进了你的账号. 所以扫码本身不登录, App 要显示「将在 某浏览器 登录网页版」, 用户点确认才算.
  - 2 分钟过期; 确认 / 取消只能一次.
"""

import secrets
from datetime import UTC, datetime, timedelta

from app.core.db import Database
from app.core.errors import QrLoginNotFoundError
from app.core.logs import LogEvent, log_event
from app.modules.auth.repositories import qr_logins
from app.modules.auth.schemas import QrLoginStatus
from app.modules.auth.services import sessions

QR_TTL = timedelta(minutes=2)


async def create(db: Database, code_challenge: str, device: str) -> tuple[str, int]:
    """网页登录页要一个二维码. 返回 (qr id, 几秒后过期)."""
    qr_id = secrets.token_urlsafe(18)
    await qr_logins.insert(
        db,
        qr_id,
        code_challenge=code_challenge,
        device=device,
        expires_at=datetime.now(UTC) + QR_TTL,
    )
    return qr_id, int(QR_TTL.total_seconds())


async def status(db: Database, qr_id: str) -> QrLoginStatus:
    """网页轮询. 不存在和过期都当作过期: 网页只需要提示「刷新二维码」. 登录码只有确认后才有."""
    doc = await qr_logins.get(db, qr_id, datetime.now(UTC))
    if doc is None:
        return QrLoginStatus(status="expired")
    return QrLoginStatus(status=doc["status"], code=doc.get("code"))


async def scan(db: Database, qr_id: str) -> str:
    """App 扫到了: 网页显示「请在手机上确认」. 返回网页的设备描述, 给确认页看."""
    doc = await qr_logins.move(db, qr_id, datetime.now(UTC), status="scanned")
    if doc is None:
        raise QrLoginNotFoundError("QR code is unknown, expired or already used")
    return str(doc["device"])


async def approve(db: Database, qr_id: str, user_id: str) -> None:
    """App 里点了确认: 用二维码绑定的 code_challenge 发一个一次性登录码, 交给网页去兑换."""
    now = datetime.now(UTC)
    doc = await qr_logins.get(db, qr_id, now)
    if doc is None:
        raise QrLoginNotFoundError("QR code is unknown, expired or already used")
    code = await sessions.create_sign_in_code(db, user_id, str(doc["code_challenge"]))
    if await qr_logins.move(db, qr_id, now, status="approved", code=code) is None:
        # 同时被取消了 (或刚好过期): 刚发的登录码没人知道, 60 秒后自己过期
        raise QrLoginNotFoundError("QR code is unknown, expired or already used")
    log_event(LogEvent.QR_LOGIN_APPROVED, user_id=user_id, device=doc["device"])


async def reject(db: Database, qr_id: str) -> None:
    """App 里点了「不是我」: 网页显示已取消. 已经确认过的取消不了 (不报错)."""
    await qr_logins.move(db, qr_id, datetime.now(UTC), status="rejected")
