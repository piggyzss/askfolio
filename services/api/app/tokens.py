"""手机 App 的登录令牌 (Day 15). 这里只有纯函数: 签 / 验访问令牌, 生成刷新令牌, 核对 PKCE.

为什么网页不用令牌, 手机要用:
  网页: 浏览器 → Next.js 服务端 (登录会话在 cookie 里) → 后端. 后端只信 Next.js (服务间密钥),
        Next.js 说是谁 (X-User-Id) 就是谁.
  手机: App → 后端, 中间没有 Next.js. 服务间密钥不能放进 App (App 安装包能被拆开),
        所以后端要自己认出 "这个请求是哪个用户发的": 登录时发令牌, 之后每个请求带着它.

两个令牌, 分工不同:

  访问令牌 (access token)  每个请求都带: Authorization: Bearer <它>
      JWT: 内容 (用户 id, 过期时间) + 我们的签名. 后端验签名就知道是谁, 不用查库, 所以快.
      代价: 发出去就收不回 (退出登录也拦不住一个还没过期的). 所以有效期很短 (15 分钟).

  刷新令牌 (refresh token)  只在访问令牌过期时用一次, 换一对新的
      一串随机字符, 库里只存它的哈希 (库被拖走也拿不到能用的令牌). 每次查库, 所以能收回:
      退出登录 = 删掉它. 有效期长 (30 天), 每续一次重新算.
      **轮换**: 每用一次就作废, 换一个新的. 一个已经作废的又被拿来用 = 有人偷了一份,
      整个登录 (同一次登录续出来的一串, 叫一个 family) 全部作废, 双方都得重新登录.

PKCE (网页把 GitHub / Google 登录交回 App 时用): App 先生成一个随机的 code_verifier,
只把它的哈希 (code_challenge) 交给网页. 网页发的一次性登录码和 challenge 绑在一起,
换令牌时要交出 verifier 原文. 登录码在跳回 App 的路上被别的 App 截走也没用: 它没有 verifier.
"""

import base64
import hashlib
import secrets
from datetime import datetime, timedelta

import jwt

ALGORITHM = "HS256"
ISSUER = "askfolio"
# 开发环境不设 token_secret 时用它. 只在开发环境生效 (见 deps.token_secret)
DEV_SECRET = "askfolio-dev-token-secret-do-not-use-in-production"


def create_access_token(user_id: str, *, secret: str, now: datetime, ttl: timedelta) -> str:
    claims = {
        "sub": user_id,
        "iss": ISSUER,
        "typ": "access",
        "iat": int(now.timestamp()),
        "exp": int((now + ttl).timestamp()),
    }
    return jwt.encode(claims, secret, algorithm=ALGORITHM)


def read_access_token(token: str, *, secret: str, now: datetime) -> str | None:
    """验签名, 过期时间, 签发方; 都对返回用户 id, 否则 None (不区分哪种错: App 的处理都一样, 去续).

    algorithms 必须写死: 不写的话, 攻击者把头里的算法改成 "none" 就能跳过签名
    (JWT 历史上最有名的漏洞).
    """
    try:
        claims = jwt.decode(
            token,
            secret,
            algorithms=[ALGORITHM],
            issuer=ISSUER,
            options={"require": ["sub", "exp", "iss"], "verify_exp": False},
        )
    except jwt.PyJWTError:
        return None
    # 过期自己判断 (不用库里的 time.time()), 测试才能把时间往前拨
    if claims.get("typ") != "access" or claims["exp"] <= now.timestamp():
        return None
    sub = claims["sub"]
    return sub if isinstance(sub, str) and sub else None


def new_secret_token() -> str:
    """刷新令牌, 一次性登录码: 32 字节随机数 (256 位), 猜中的可能可以忽略."""
    return secrets.token_urlsafe(32)


def token_hash(token: str) -> str:
    """库里只存哈希. 令牌本身已经是高熵随机数, 不需要加盐或慢哈希 (那是给密码这种低熵输入的)."""
    return hashlib.sha256(token.encode()).hexdigest()


def pkce_challenge(verifier: str) -> str:
    """S256: base64url(sha256(verifier)), 去掉末尾的 = (RFC 7636)."""
    digest = hashlib.sha256(verifier.encode("ascii")).digest()
    return base64.urlsafe_b64encode(digest).rstrip(b"=").decode("ascii")


def pkce_matches(verifier: str, challenge: str) -> bool:
    return secrets.compare_digest(pkce_challenge(verifier), challenge)
