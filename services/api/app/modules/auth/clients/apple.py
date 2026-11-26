"""通过 Apple 登录: 验证 iPhone 上拿到的身份令牌 (identity token).

iOS 上架规定: App 里只要有第三方登录 (GitHub / Google), 就必须同时提供 "通过 Apple 登录".
它在 iPhone 上原生弹出 (面容 ID 确认), 不经过网页. 结束后 App 拿到 Apple 签的一个 JWT:

    { iss: "https://appleid.apple.com", aud: <我们 App 的 bundle id>,
      sub: <这个 Apple 账号在我们这的 id>, exp, nonce: <App 发起时给的随机数的 sha256>, ... }

App 把它原样交给后端, 后端要核对四件事:
  1. 签名: 是 Apple 签的. 用 Apple 公开的公钥验
     (https://appleid.apple.com/auth/keys, 会轮换, 按令牌头里的 kid 取)
  2. aud: 是签给**我们** App 的. 不查的话, 别的 App 拿到的 Apple 令牌也能来登录我们
  3. 没过期
  4. nonce: App 发起时生成一个随机串 raw, 只把 sha256(raw) 交给 Apple (写进令牌), raw 交给我们.
     我们算 sha256(raw) 和令牌里的比. 防的是 "重放": 偷到一个旧令牌的人, 拿不出对应的 raw.

名字只在第一次授权时由 iPhone 给 App (令牌里没有), 所以由 App 另外传上来.
不存邮箱 (和 GitHub / Google 一样, 见 app/modules/auth/repositories/users.py).
"""

import asyncio
import hashlib
import secrets
from typing import Any, Protocol

import jwt

from app.core.errors import AppleSignInUnavailableError, AppleTokenInvalidError

ISSUER = "https://appleid.apple.com"
JWKS_URL = "https://appleid.apple.com/auth/keys"


def nonce_hash(raw_nonce: str) -> str:
    return hashlib.sha256(raw_nonce.encode()).hexdigest()


class AppleVerifier(Protocol):
    async def verify(self, identity_token: str, raw_nonce: str) -> str:
        """验通过返回 Apple 账号 id (sub). 验不过抛 AppleTokenInvalidError."""
        ...


class JwksAppleVerifier:
    """用 Apple 的公钥验. 公钥集合由 PyJWKClient 缓存, 遇到不认识的 kid (Apple 换钥了) 才重新取."""

    def __init__(self, client_ids: list[str], jwks_url: str = JWKS_URL) -> None:
        self._client_ids = client_ids
        self._jwks = jwt.PyJWKClient(jwks_url, cache_keys=True, lifespan=24 * 3600)

    async def verify(self, identity_token: str, raw_nonce: str) -> str:
        try:
            # 取公钥是同步的网络请求: 放进线程, 不卡事件循环
            key = await asyncio.to_thread(self._jwks.get_signing_key_from_jwt, identity_token)
        except jwt.PyJWKClientConnectionError as e:
            raise AppleSignInUnavailableError("can't fetch Apple's keys", retryable=True) from e
        except jwt.PyJWTError as e:
            raise AppleTokenInvalidError("unknown signing key") from e
        return check_claims(identity_token, key.key, self._client_ids, raw_nonce)


def check_claims(identity_token: str, key: Any, client_ids: list[str], raw_nonce: str) -> str:
    """验签名, iss, aud, exp, nonce. 拆出来是为了测试: 测试用自己生成的密钥签, 不访问 Apple."""
    try:
        claims = jwt.decode(
            identity_token,
            key,
            algorithms=["RS256"],  # 写死, 理由见 app/modules/auth/services/tokens.py 的 read_access_token
            audience=client_ids,
            issuer=ISSUER,
            options={"require": ["sub", "exp", "iss", "aud"]},
        )
    except jwt.PyJWTError as e:
        raise AppleTokenInvalidError(f"identity token rejected: {type(e).__name__}") from e
    nonce = claims.get("nonce")
    if not isinstance(nonce, str) or not secrets.compare_digest(nonce, nonce_hash(raw_nonce)):
        raise AppleTokenInvalidError("nonce mismatch")
    sub = claims["sub"]
    if not isinstance(sub, str) or not sub:
        raise AppleTokenInvalidError("missing sub")
    return sub
