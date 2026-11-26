"""网页版的 Learn 只给 App 用户 + 扫码登录网页 (docs/ideas/account/app-unlock-qr-login.md).

App 用户 = 在手机 App 里登录过 (App 付费下载, 能登录就是买过). 网页那条路 (X-User-Id) 看标记,
App 那条路 (访问令牌) 直接放行.
"""

from datetime import UTC, datetime, timedelta

from app.core.errors import ErrorCode
from app.modules.auth.repositories import qr_logins
from app.modules.auth.services.tokens import pkce_challenge
from tests.conftest import as_user, make_kb
from tests.test_sessions import (  # noqa: F401 (sms 是 fixture)
    PHONE,
    VERIFIER,
    bearer,
    error_code,
    phone_sign_in,
    sms,
)


async def web_phone_sign_in(client) -> str:
    r = await client.post("/auth/phone/verify", json={"phone": PHONE, "code": "000000"})
    assert r.status_code == 200, r.text
    return str(r.json()["data"]["id"])


async def learn_overview(client, kb_id: str, headers: dict[str, str]):
    return await client.get(f"/knowledge-bases/{kb_id}/learn", headers=headers)


# ----------------------------------------------------------------------------- Learn 的门


async def test_web_only_user_is_locked_until_signing_in_once_in_the_app(
    client,
    sms,  # noqa: F811
    app_gate,
) -> None:
    me = await web_phone_sign_in(client)
    kb = await make_kb(client, user=me)

    r = await learn_overview(client, kb, as_user(me))
    assert r.status_code == 403
    assert error_code(r) == ErrorCode.LEARN_REQUIRES_APP
    # 问答、文档这些不受影响
    assert (await client.get(f"/knowledge-bases/{kb}", headers=as_user(me))).status_code == 200

    # 后来买了 App, 用同一个手机号登录 → 同一个用户, 打上标记, 网页解锁
    pair = await phone_sign_in(client)
    assert pair["user"]["id"] == me
    assert (await learn_overview(client, kb, as_user(me))).status_code == 200


async def test_requests_from_the_app_are_never_locked(client, db, sms, app_gate) -> None:  # noqa: F811
    """功能上线时 App 手上还拿着旧的访问令牌 (那时还没有标记): 带令牌的请求直接放行."""
    pair = await phone_sign_in(client)
    me = pair["user"]["id"]
    kb = await make_kb(client, user=me)
    await db["users"].update_one({"_id": me}, {"$unset": {"app_since": ""}})

    assert (await learn_overview(client, kb, bearer(pair["access_token"]))).status_code == 200
    assert (await learn_overview(client, kb, as_user(me))).status_code == 403
    # 续期时补上标记
    r = await client.post("/session/refresh", json={"refresh_token": pair["refresh_token"]})
    assert r.status_code == 200
    assert (await learn_overview(client, kb, as_user(me))).status_code == 200


async def test_the_app_mark_is_set_once(client, db, sms) -> None:  # noqa: F811
    pair = await phone_sign_in(client)
    first = (await db["users"].find_one({"_id": pair["user"]["id"]}))["app_since"]
    await client.post("/session/refresh", json={"refresh_token": pair["refresh_token"]})
    assert (await db["users"].find_one({"_id": pair["user"]["id"]}))["app_since"] == first


# ----------------------------------------------------------------------------- 扫码登录


async def create_qr(client) -> str:
    r = await client.post(
        "/auth/qr", json={"code_challenge": pkce_challenge(VERIFIER), "device": "Chrome · macOS"}
    )
    assert r.status_code == 201, r.text
    assert r.json()["data"]["expires_in"] == 120
    return str(r.json()["data"]["id"])


async def qr_status(client, qr_id: str) -> dict:
    r = await client.get(f"/auth/qr/{qr_id}")
    assert r.status_code == 200
    return dict(r.json()["data"])


async def test_scan_confirm_and_sign_in_on_the_web(client, sms, app_gate) -> None:  # noqa: F811
    pair = await phone_sign_in(client)
    app_auth = bearer(pair["access_token"])
    qr_id = await create_qr(client)
    assert (await qr_status(client, qr_id)) == {"status": "pending", "code": None}

    # App 扫到: 确认页显示网页的设备; 网页显示「请在手机上确认」
    r = await client.post(f"/qr/{qr_id}/scan", headers=app_auth)
    assert r.json()["data"] == {"device": "Chrome · macOS"}
    assert (await qr_status(client, qr_id))["status"] == "scanned"

    # 确认 → 网页拿到登录码, 和浏览器留着的 code_verifier 一起兑换出这个用户
    assert (await client.post(f"/qr/{qr_id}/approve", headers=app_auth)).status_code == 204
    status = await qr_status(client, qr_id)
    assert status["status"] == "approved" and status["code"]
    r = await client.post(
        "/auth/app-codes/redeem", json={"code": status["code"], "code_verifier": VERIFIER}
    )
    me = r.json()["data"]["id"]
    assert me == pair["user"]["id"]

    # 扫码登录进网页的人本来就是 App 用户: Learn 是开的
    kb = await make_kb(client, user=me)
    assert (await learn_overview(client, kb, as_user(me))).status_code == 200

    # 不能再确认第二次
    r = await client.post(f"/qr/{qr_id}/approve", headers=app_auth)
    assert error_code(r) == ErrorCode.QR_LOGIN_NOT_FOUND


async def test_seeing_the_qr_code_is_not_enough(client, sms) -> None:  # noqa: F811
    """二维码 (和轮询拿到的登录码) 别人看得到, 但兑换要发起的浏览器手里的 code_verifier."""
    pair = await phone_sign_in(client)
    qr_id = await create_qr(client)
    await client.post(f"/qr/{qr_id}/approve", headers=bearer(pair["access_token"]))
    code = (await qr_status(client, qr_id))["code"]
    r = await client.post("/auth/app-codes/redeem", json={"code": code, "code_verifier": "x" * 43})
    assert error_code(r) == ErrorCode.SIGN_IN_CODE_INVALID


async def test_only_the_app_can_confirm(client, sms) -> None:  # noqa: F811
    """网页 (Next.js 那条路) 不能确认: 否则不用 App 也能把网页登录出去."""
    me = await web_phone_sign_in(client)
    qr_id = await create_qr(client)
    for action in ("scan", "approve", "reject"):
        r = await client.post(f"/qr/{qr_id}/{action}", headers=as_user(me))
        assert r.status_code == 403
        assert error_code(r) == ErrorCode.APP_REQUIRED
    assert (await qr_status(client, qr_id))["status"] == "pending"


async def test_reject_then_confirm_does_nothing(client, sms) -> None:  # noqa: F811
    pair = await phone_sign_in(client)
    app_auth = bearer(pair["access_token"])
    qr_id = await create_qr(client)
    assert (await client.post(f"/qr/{qr_id}/reject", headers=app_auth)).status_code == 204
    assert (await qr_status(client, qr_id)) == {"status": "rejected", "code": None}
    r = await client.post(f"/qr/{qr_id}/approve", headers=app_auth)
    assert error_code(r) == ErrorCode.QR_LOGIN_NOT_FOUND


async def test_expired_and_unknown_codes(client, db, sms) -> None:  # noqa: F811
    pair = await phone_sign_in(client)
    qr_id = await create_qr(client)
    await db[qr_logins.COLLECTION].update_one(
        {"_id": qr_id}, {"$set": {"expires_at": datetime.now(UTC) - timedelta(seconds=1)}}
    )
    assert (await qr_status(client, qr_id))["status"] == "expired"
    r = await client.post(f"/qr/{qr_id}/scan", headers=bearer(pair["access_token"]))
    assert error_code(r) == ErrorCode.QR_LOGIN_NOT_FOUND
    assert (await qr_status(client, "no-such-code"))["status"] == "expired"
