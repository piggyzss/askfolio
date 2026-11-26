"""用户 API key 的加密存储.

用 Fernet (cryptography 库): AES 加密 + HMAC 校验, 一个函数加密, 一个函数解密,
不需要自己挑算法, 管 IV - 自己拼加密方案是最容易出安全问题的地方之一.

数据库里只有密文. 就算数据库被拖走, 没有主密钥 (在 Railway 环境变量里) 也解不开.
主密钥和数据库分开存放, 这才有意义: 放在一起, 等于把钥匙挂在锁上.
"""

from cryptography.fernet import Fernet, InvalidToken

from app.core.config import get_settings
from app.core.errors import CredentialsNotConfiguredError

# 本地开发没配主密钥时用的固定密钥: 只为让开发环境开箱能用.
# 它写在代码里, 等于公开, 所以线上 (environment 不是 development) 绝不使用.
_DEV_KEY = b"ZGV2LW9ubHktYXNrZm9saW8tY3JlZGVudGlhbC1rZXk="


def _fernet() -> Fernet:
    s = get_settings()
    if s.credentials_key is not None:
        return Fernet(s.credentials_key.get_secret_value().encode())
    if s.environment == "development":
        return Fernet(_DEV_KEY)
    raise CredentialsNotConfiguredError("ASKFOLIO_CREDENTIALS_KEY is not set")


def encrypt(plaintext: str) -> str:
    return _fernet().encrypt(plaintext.encode()).decode()


def decrypt(token: str) -> str | None:
    """解不开 (主密钥换过了) 就返回 None: 当作用户没存过 key, 让他重新填, 而不是整个请求 500."""
    try:
        return _fernet().decrypt(token.encode()).decode()
    except InvalidToken:
        return None
