"""登录: GitHub / Google 换用户 id, 手机号验证码登录, 用户设置并进 users 集合.

短信用假的 (RecordingSms): 记下发了几条, 验证码固定 000000, 不调阿里云.
"""

from collections.abc import Iterator

import pytest
from app.errors import ErrorCode, PhoneSignInUnavailableError
from app.main import app
from app.repositories import users
from app.sms import FakeSms, get_sms

PHONE = "13800138000"


class RecordingSms(FakeSms):
    def __init__(self, fail: Exception | None = None) -> None:
        self.sent: list[str] = []
        self.fail = fail

    async def send_code(self, phone: str) -> None:
        if self.fail:
            raise self.fail
        self.sent.append(phone)


@pytest.fixture
def sms() -> Iterator[RecordingSms]:
    fake = RecordingSms()
    app.dependency_overrides[get_sms] = lambda: fake
    yield fake
    app.dependency_overrides.pop(get_sms, None)


async def send(client, phone=PHONE, ip="1.2.3.4"):
    return await client.post("/auth/phone/code", json={"phone": phone, "client_ip": ip})


async def verify(client, phone=PHONE, code="000000"):
    return await client.post("/auth/phone/verify", json={"phone": phone, "code": code})


# ----------------------------------------------------------------------------- GitHub / Google


async def test_oauth_keeps_the_old_id_format_and_refreshes_the_profile(client, db) -> None:
    body = {"provider": "github", "provider_account_id": "1", "name": "Ada", "image": "https://a/1"}
    r = await client.post("/auth/oauth", json=body)
    assert r.status_code == 200
    # 老用户的数据都挂在 "github:1" 下: id 不能变
    assert r.json()["data"] == {
        "id": "github:1",
        "name": "Ada",
        "avatar": {"kind": "url", "url": "https://a/1", "version": None},
        "phone_last4": None,
    }

    # 在 GitHub 改了名字: 下次登录跟着变, 还是同一个用户
    r = await client.post("/auth/oauth", json={**body, "name": "Ada L."})
    assert r.json()["data"]["id"] == "github:1"
    doc = await db.users.find_one({"_id": "github:1"})
    assert doc["name"] == "Ada L."
    assert "email" not in doc
    assert await db.accounts.count_documents({}) == 1


async def test_same_number_on_another_provider_is_another_account(client) -> None:
    gh = await client.post("/auth/oauth", json={"provider": "github", "provider_account_id": "7"})
    go = await client.post("/auth/oauth", json={"provider": "google", "provider_account_id": "7"})
    assert gh.json()["data"]["id"] != go.json()["data"]["id"]


# ----------------------------------------------------------------------------- 手机号


async def test_phone_sign_in_creates_a_user_once(client, db, sms) -> None:
    r = await send(client, phone="+86 138-0013-8000")
    assert r.status_code == 200
    assert r.json()["data"] == {"resend_after": 60}
    assert sms.sent == [PHONE]  # 各种写法规整成同一个号码

    first = (await verify(client)).json()["data"]
    assert first["id"].startswith("u_")
    assert PHONE not in first["id"]  # id 里不带手机号
    assert first["phone_last4"] == "8000"
    assert first["name"] is None

    # 再登录一次: 同一个用户
    second = (await verify(client, phone="8613800138000")).json()["data"]
    assert second["id"] == first["id"]
    assert await db.users.count_documents({}) == 1
    # 额度计数器的 key 里没有明文号码
    assert not await db.quota.find_one({"_id": {"$regex": PHONE}})


async def test_wrong_code_is_rejected(client, sms) -> None:
    r = await verify(client, code="123456")
    assert r.status_code == 401
    assert r.json()["code"] == ErrorCode.PHONE_CODE_INVALID


async def test_not_a_mobile_number_is_a_validation_error(client, sms) -> None:
    r = await send(client, phone="12345")
    assert r.status_code == 422
    assert sms.sent == []


async def test_daily_send_limit_per_number(client, sms) -> None:
    for _ in range(10):
        assert (await send(client)).status_code == 200
    r = await send(client)
    assert r.status_code == 429
    assert r.json()["code"] == ErrorCode.PHONE_CODE_TOO_FREQUENT
    assert r.json()["details"]["retry_after"] > 0
    assert len(sms.sent) == 10
    # 别的号码不受影响
    assert (await send(client, phone="13900139000")).status_code == 200


async def test_daily_send_limit_per_ip(client, sms) -> None:
    for i in range(30):
        assert (await send(client, phone=f"1390000{i:04d}")).status_code == 200
    assert (await send(client, phone="13700137000")).status_code == 429
    assert (await send(client, phone="13700137000", ip="5.6.7.8")).status_code == 200


async def test_a_failed_send_does_not_count(client, sms) -> None:
    sms.fail = PhoneSignInUnavailableError("down", retryable=True)
    for _ in range(12):
        assert (await send(client)).status_code == 503
    sms.fail = None
    assert (await send(client)).status_code == 200


async def test_guessing_codes_is_limited(client, sms) -> None:
    for _ in range(10):
        assert (await verify(client, code="111111")).status_code == 401
    # 第 11 次: 就算猜对了也不让试
    r = await verify(client)
    assert r.status_code == 429


async def test_phone_sign_in_is_off_without_an_sms_service(client) -> None:
    app.dependency_overrides[get_sms] = lambda: None
    try:
        r = await send(client)
    finally:
        app.dependency_overrides.pop(get_sms, None)
    assert r.status_code == 503
    assert r.json()["code"] == ErrorCode.PHONE_SIGN_IN_UNAVAILABLE


# ----------------------------------------------------------------------------- users 集合


async def test_old_user_settings_move_into_users(client, db) -> None:
    await db.users.insert_one({"_id": "github:1", "name": "Ada"})
    await db.user_settings.insert_many(
        [
            {"_id": "github:1", "prefer_own_key": True},
            {"_id": "google:2", "answer": {"language": "zh", "length": "short"}},
        ]
    )
    assert await users.migrate_user_settings(db) == 2
    assert await db.users.find_one({"_id": "github:1"}) == {
        "_id": "github:1",
        "name": "Ada",
        "prefer_own_key": True,
    }
    assert (await db.users.find_one({"_id": "google:2"}))["answer"]["language"] == "zh"
    assert "user_settings" not in await db.list_collection_names()
    # 再跑一次什么都不做
    assert await users.migrate_user_settings(db) == 0


async def test_settings_and_profile_share_one_document(client, db) -> None:
    await client.post(
        "/auth/oauth", json={"provider": "github", "provider_account_id": "1", "name": "Ada"}
    )
    r = await client.patch(
        "/me/llm-settings", json={"prefer_own_key": True}, headers={"X-User-Id": "github:1"}
    )
    assert r.status_code == 200
    doc = await db.users.find_one({"_id": "github:1"})
    assert doc["name"] == "Ada"
    assert doc["prefer_own_key"] is True
