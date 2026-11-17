"""登录方式: 哪个第三方账号 / 哪个手机号, 属于哪个用户.

    { _id: "github:12345",       provider: "github", user_id: "github:12345", created_at }
    { _id: "phone:13800138000",  provider: "phone",  user_id: "u_3f9c...",    created_at }

_id 直接用 "登录方式:该方式下的账号", 天然唯一: 同一个 GitHub 账号, 同一个手机号, 只能属于一个用户,
不用另建唯一索引. 两个请求同时为同一个新号码建用户时, 后插入的撞 _id, 改为读先插入的那条 (见 link).

以后做 "账号绑定" (同一个人的 GitHub 和手机号算一个用户) 就是往这里多插一条, user_id 指向同一个人.
"""

from datetime import datetime

from pymongo.errors import DuplicateKeyError

from app.db import Database

COLLECTION = "accounts"


def account_key(provider: str, account_id: str) -> str:
    return f"{provider}:{account_id}"


async def find_user_id(db: Database, provider: str, account_id: str) -> str | None:
    doc = await db[COLLECTION].find_one({"_id": account_key(provider, account_id)}, {"user_id": 1})
    return str(doc["user_id"]) if doc else None


async def link(db: Database, provider: str, account_id: str, user_id: str, now: datetime) -> str:
    """把这个登录方式挂到 user_id 上, 返回最终属于谁.

    已经被别人挂上了 (并发时另一个请求先插入): 以已有的为准, 返回那个 user_id.
    """
    key = account_key(provider, account_id)
    try:
        await db[COLLECTION].insert_one(
            {"_id": key, "provider": provider, "user_id": user_id, "created_at": now}
        )
    except DuplicateKeyError:
        existing = await find_user_id(db, provider, account_id)
        assert existing is not None
        return existing
    return user_id


async def ensure_indexes(db: Database) -> None:
    # 按用户列出他所有的登录方式 (以后的账号绑定页, 删除账号时一起删)
    await db[COLLECTION].create_index("user_id")
