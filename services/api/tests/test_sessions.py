"""手机 App 的令牌登录 (Day 15): 四种登录换令牌, 带令牌调业务接口, 续期 / 轮换 / 被偷检测, 退出.

短信用假的 (验证码 000000). Apple 用自己生成的 RSA 密钥签令牌, 不访问 Apple.
"""

import time
from collections.abc import Iterator
from datetime import UTC, datetime, timedelta

import jwt
import pytest
from app.core.config import get_settings
from app.core.errors import ErrorCode
from app.main import app
from app.modules.auth.clients.apple import ISSUER, check_claims, nonce_hash
from app.modules.auth.clients.sms import FakeSms, get_sms
from app.modules.auth.router_sessions import get_apple_verifier
from app.modules.auth.services.tokens import (
    DEV_SECRET,
    create_access_token,
    pkce_challenge,
    read_access_token,
)
from cryptography.hazmat.primitives.asymmetric import rsa
from tests.conftest import as_user

PHONE = "13800138000"
VERIFIER = "v" * 43 + "-._~0123456789"
NOW = datetime(2026, 11, 18, tzinfo=UTC)
SECRET = "test-secret-at-least-32-bytes-long!!"


@pytest.fixture
def sms() -> Iterator[FakeSms]:
    fake = FakeSms()
    app.dependency_overrides[get_sms] = lambda: fake
    yield fake
    app.dependency_overrides.pop(get_sms, None)


async def phone_sign_in(client) -> dict:
    r = await client.post("/session/phone", json={"phone": PHONE, "code": "000000"})
    assert r.status_code == 200, r.text
    return r.json()["data"]


def bearer(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def error_code(r) -> int:
    return r.json()["code"]


# ----------------------------------------------------------------------------- 纯函数


def test_access_token_round_trip_and_expiry() -> None:
    token = create_access_token("u_1", secret=SECRET, now=NOW, ttl=timedelta(minutes=15))
    assert read_access_token(token, secret=SECRET, now=NOW) == "u_1"
    assert read_access_token(token, secret=SECRET, now=NOW + timedelta(minutes=16)) is None
    assert (
        read_access_token(token, secret="another-secret-that-is-32-bytes-long!", now=NOW) is None
    )  # 不是我们签的


def test_unsigned_token_is_rejected() -> None:
    """alg=none: 不带签名的 JWT. 验证时写死算法, 它就过不去."""
    forged = jwt.encode(
        {"sub": "u_1", "iss": "askfolio", "typ": "access", "exp": 2**40}, None, "none"
    )
    assert read_access_token(forged, secret=SECRET, now=NOW) is None


def test_pkce_s256_matches_rfc_example() -> None:
    # RFC 7636 附录 B 的例子
    verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"
    assert pkce_challenge(verifier) == "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM"


# ----------------------------------------------------------------- 手机号 → 令牌 → 业务接口


async def test_phone_sign_in_gives_tokens_that_work_on_business_routes(client, sms) -> None:
    r = await client.post("/session/phone/code", json={"phone": PHONE})
    assert r.status_code == 200

    pair = await phone_sign_in(client)
    assert pair["token_type"] == "Bearer"
    assert pair["expires_in"] == 15 * 60
    assert pair["user"]["phone_last4"] == "8000"

    me = await client.get("/me", headers=bearer(pair["access_token"]))
    assert me.status_code == 200
    assert me.json()["data"]["id"] == pair["user"]["id"]

    # 业务接口照常可用, 数据按令牌里的用户隔离
    kb = await client.post(
        "/knowledge-bases",
        json={"name": "mine", "visibility": "private"},
        headers=bearer(pair["access_token"]),
    )
    assert kb.status_code == 201
    assert kb.json()["data"]["owner_id"] == pair["user"]["id"]


async def test_same_phone_on_web_and_app_is_the_same_user(client, sms) -> None:
    web = await client.post("/auth/phone/verify", json={"phone": PHONE, "code": "000000"})
    pair = await phone_sign_in(client)
    assert pair["user"]["id"] == web.json()["data"]["id"]


async def test_wrong_code_gives_no_tokens(client, sms) -> None:
    r = await client.post("/session/phone", json={"phone": PHONE, "code": "123456"})
    assert r.status_code == 401
    assert error_code(r) == ErrorCode.PHONE_CODE_INVALID


# ----------------------------------------------------------------------------- 带令牌的请求


async def test_bad_or_expired_token_is_401_and_never_falls_back_to_x_user_id(client) -> None:
    for header in ("Bearer nonsense", "Basic abc", "Bearer"):
        r = await client.get("/knowledge-bases", headers={"Authorization": header, **as_user("x")})
        assert r.status_code == 401
        assert error_code(r) == ErrorCode.ACCESS_TOKEN_INVALID

    expired = create_access_token(
        "u_1",
        secret=DEV_SECRET,
        now=datetime.now(UTC) - timedelta(hours=1),
        ttl=timedelta(minutes=15),
    )
    r = await client.get("/knowledge-bases", headers=bearer(expired))
    assert error_code(r) == ErrorCode.ACCESS_TOKEN_INVALID


async def test_token_works_without_the_internal_key(client, sms, monkeypatch) -> None:
    """线上配了服务间密钥: App 不带密钥, 只带令牌也能调业务接口; 但调不了只给 Next.js 的 /auth/*."""
    pair = await phone_sign_in(client)
    monkeypatch.setattr(get_settings(), "internal_api_key", "s3cret")
    token = bearer(pair["access_token"])
    assert (await client.get("/knowledge-bases", headers=token)).status_code == 200
    r = await client.post(
        "/auth/oauth", json={"provider": "github", "provider_account_id": "1"}, headers=token
    )
    assert r.status_code == 401
    # 没带令牌也没带密钥: 照旧 401
    assert (await client.get("/knowledge-bases", headers=as_user("x"))).status_code == 401


async def test_without_token_secret_outside_development_token_sign_in_is_off(
    client, sms, monkeypatch
) -> None:
    pair = await phone_sign_in(client)
    monkeypatch.setattr(get_settings(), "environment", "production")
    monkeypatch.setattr(get_settings(), "internal_api_key", "s3cret")
    r = await client.post("/session/refresh", json={"refresh_token": pair["refresh_token"]})
    assert r.status_code == 503
    assert error_code(r) == ErrorCode.TOKEN_SIGN_IN_UNAVAILABLE
    # 开发密钥签的令牌, 在线上不认
    r = await client.get("/knowledge-bases", headers=bearer(pair["access_token"]))
    assert error_code(r) == ErrorCode.ACCESS_TOKEN_INVALID


def test_empty_token_secret_counts_as_unset() -> None:
    from app.core.config import Settings
    from app.modules.auth.services.sessions import signing_secret
    from pydantic import SecretStr

    prod = Settings(
        environment="production", internal_api_key="k", embedding_api_key=SecretStr("e")
    )
    assert signing_secret(prod.model_copy(update={"token_secret": SecretStr("")})) is None
    dev = Settings(environment="development")
    assert signing_secret(dev.model_copy(update={"token_secret": SecretStr("")})) == DEV_SECRET


# ----------------------------------------------------------------------------- 续期 / 轮换 / 退出


async def test_refresh_rotates_and_reuse_kills_the_whole_sign_in(client, sms) -> None:
    first = await phone_sign_in(client)
    r = await client.post("/session/refresh", json={"refresh_token": first["refresh_token"]})
    assert r.status_code == 200
    second = r.json()["data"]
    assert second["refresh_token"] != first["refresh_token"]
    assert second["user"]["id"] == first["user"]["id"]

    # 旧的再用一次 = 有人手里有副本: 拒绝, 而且整串作废, 连刚换出来的新令牌也不能用了
    r = await client.post("/session/refresh", json={"refresh_token": first["refresh_token"]})
    assert r.status_code == 401
    assert error_code(r) == ErrorCode.SESSION_EXPIRED
    r = await client.post("/session/refresh", json={"refresh_token": second["refresh_token"]})
    assert error_code(r) == ErrorCode.SESSION_EXPIRED


async def test_other_sign_ins_survive_a_theft_detection(client, sms) -> None:
    """手机和平板各登录一次: 一台上的令牌被偷, 只踢那一台."""
    phone, tablet = await phone_sign_in(client), await phone_sign_in(client)
    await client.post("/session/refresh", json={"refresh_token": phone["refresh_token"]})
    await client.post("/session/refresh", json={"refresh_token": phone["refresh_token"]})
    r = await client.post("/session/refresh", json={"refresh_token": tablet["refresh_token"]})
    assert r.status_code == 200


async def test_expired_refresh_token_is_rejected(client, sms, db) -> None:
    pair = await phone_sign_in(client)
    await db.refresh_tokens.update_many(
        {}, {"$set": {"expires_at": datetime.now(UTC) - timedelta(seconds=1)}}
    )
    r = await client.post("/session/refresh", json={"refresh_token": pair["refresh_token"]})
    assert error_code(r) == ErrorCode.SESSION_EXPIRED


async def test_sign_out_revokes_the_refresh_token(client, sms, db) -> None:
    pair = await phone_sign_in(client)
    r = await client.post("/session/sign-out", json={"refresh_token": pair["refresh_token"]})
    assert r.status_code == 204
    r = await client.post("/session/refresh", json={"refresh_token": pair["refresh_token"]})
    assert error_code(r) == ErrorCode.SESSION_EXPIRED
    # 不对的令牌也是 204: 退出的结果一样
    r = await client.post("/session/sign-out", json={"refresh_token": "nope"})
    assert r.status_code == 204


async def test_refresh_tokens_are_stored_hashed(client, sms, db) -> None:
    pair = await phone_sign_in(client)
    doc = await db.refresh_tokens.find_one({})
    assert doc["_id"] != pair["refresh_token"]
    assert pair["refresh_token"] not in str(doc)


# ------------------------------------------------- GitHub / Google: 网页交回的登录码


async def make_code(client, user="github:1", challenge=None) -> str:
    await client.post(
        "/auth/oauth", json={"provider": "github", "provider_account_id": "1", "name": "Ada"}
    )
    r = await client.post(
        "/auth/app-codes",
        json={"code_challenge": challenge or pkce_challenge(VERIFIER)},
        headers=as_user(user),
    )
    assert r.status_code == 201, r.text
    return r.json()["data"]["code"]


async def test_web_hands_a_code_to_the_app(client) -> None:
    code = await make_code(client)
    r = await client.post("/session/code", json={"code": code, "code_verifier": VERIFIER})
    assert r.status_code == 200
    assert r.json()["data"]["user"] == {
        "id": "github:1",
        "name": "Ada",
        "avatar": None,
        "phone_last4": None,
    }


async def test_code_is_single_use_and_needs_the_verifier(client) -> None:
    code = await make_code(client)
    wrong = "w" * 43
    r = await client.post("/session/code", json={"code": code, "code_verifier": wrong})
    assert error_code(r) == ErrorCode.SIGN_IN_CODE_INVALID
    # 猜错一次, 码就作废了: 拿对的 verifier 也不行 (防止截到码的人反复猜)
    r = await client.post("/session/code", json={"code": code, "code_verifier": VERIFIER})
    assert error_code(r) == ErrorCode.SIGN_IN_CODE_INVALID

    code = await make_code(client)
    assert (
        await client.post("/session/code", json={"code": code, "code_verifier": VERIFIER})
    ).status_code == 200
    r = await client.post("/session/code", json={"code": code, "code_verifier": VERIFIER})
    assert error_code(r) == ErrorCode.SIGN_IN_CODE_INVALID


async def test_expired_code_is_rejected(client, db) -> None:
    code = await make_code(client)
    await db.sign_in_codes.update_many(
        {}, {"$set": {"expires_at": datetime.now(UTC) - timedelta(seconds=1)}}
    )
    r = await client.post("/session/code", json={"code": code, "code_verifier": VERIFIER})
    assert error_code(r) == ErrorCode.SIGN_IN_CODE_INVALID


async def test_desktop_redeems_a_code_for_the_user(client, db) -> None:
    """桌面 App: 网页服务端拿登录码 + verifier 兑换出用户 (不发令牌), 码同样只能用一次."""
    code = await make_code(client)
    r = await client.post("/auth/app-codes/redeem", json={"code": code, "code_verifier": VERIFIER})
    assert r.status_code == 200
    assert r.json()["data"]["id"] == "github:1"
    assert await db.refresh_tokens.count_documents({}) == 0  # 没有发 App 的令牌
    r = await client.post("/auth/app-codes/redeem", json={"code": code, "code_verifier": VERIFIER})
    assert error_code(r) == ErrorCode.SIGN_IN_CODE_INVALID

    code = await make_code(client)
    r = await client.post("/auth/app-codes/redeem", json={"code": code, "code_verifier": "w" * 43})
    assert error_code(r) == ErrorCode.SIGN_IN_CODE_INVALID


async def test_app_codes_are_only_for_next(client, monkeypatch) -> None:
    """要登录码的接口相信 X-User-Id: 线上只有带服务间密钥的 Next.js 能调."""
    monkeypatch.setattr(get_settings(), "internal_api_key", "s3cret")
    r = await client.post(
        "/auth/app-codes",
        json={"code_challenge": pkce_challenge(VERIFIER)},
        headers=as_user("github:1"),
    )
    assert r.status_code == 401


# ----------------------------------------------------------------------------- Apple


BUNDLE = "app.askfolio.mobile"
_KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)


def apple_token(*, sub="000123.abc", aud=BUNDLE, nonce="n" * 32, exp_in=600, key=_KEY) -> str:
    now = int(time.time())
    claims = {
        "iss": ISSUER,
        "aud": aud,
        "sub": sub,
        "iat": now,
        "exp": now + exp_in,
        "nonce": nonce_hash(nonce),
    }
    return jwt.encode(claims, key, algorithm="RS256")


class FakeApple:
    async def verify(self, identity_token: str, raw_nonce: str) -> str:
        return check_claims(identity_token, _KEY.public_key(), [BUNDLE], raw_nonce)


@pytest.fixture
def apple() -> Iterator[None]:
    app.dependency_overrides[get_apple_verifier] = FakeApple
    yield
    app.dependency_overrides.pop(get_apple_verifier, None)


def test_apple_claims_are_all_checked() -> None:
    from app.core.errors import AppleTokenInvalidError

    public = _KEY.public_key()
    nonce = "n" * 32
    assert check_claims(apple_token(), public, [BUNDLE], nonce) == "000123.abc"
    bad = [
        apple_token(aud="com.someone.else"),  # 签给别的 App 的
        apple_token(exp_in=-10),  # 过期
        apple_token(
            key=rsa.generate_private_key(public_exponent=65537, key_size=2048)
        ),  # 不是 Apple 签的
    ]
    for token in bad:
        with pytest.raises(AppleTokenInvalidError):
            check_claims(token, public, [BUNDLE], nonce)
    with pytest.raises(AppleTokenInvalidError):
        check_claims(apple_token(), public, [BUNDLE], "a different raw nonce")  # 重放


async def test_apple_sign_in_keeps_the_first_name(client, apple) -> None:
    body = {"identity_token": apple_token(), "nonce": "n" * 32, "name": "Ada"}
    first = (await client.post("/session/apple", json=body)).json()["data"]
    assert first["user"]["name"] == "Ada"
    assert first["user"]["id"].startswith("u_")

    # 之后登录 iPhone 不再给名字: 不能把名字清掉, 还是同一个用户
    again = (await client.post("/session/apple", json={**body, "name": None})).json()["data"]
    assert again["user"] == first["user"]


async def test_apple_sign_in_off_without_client_ids(client) -> None:
    r = await client.post("/session/apple", json={"identity_token": "x", "nonce": "n" * 32})
    assert r.status_code == 503
    assert error_code(r) == ErrorCode.APPLE_SIGN_IN_UNAVAILABLE
