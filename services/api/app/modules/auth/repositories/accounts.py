"""登录方式: 哪个第三方账号 / 哪个手机号, 属于哪个用户.

    { _id: "github:12345",       provider: "github", user_id: "github:12345", created_at }
    { _id: "phone:13800138000",  provider: "phone",  user_id: "u_3f9c...",    created_at }

_id 直接用 "登录方式:该方式下的账号", 天然唯一: 同一个 GitHub 账号, 同一个手机号, 只能属于一个用户,
不用另建唯一索引. 两个请求同时为同一个新号码建用户时, 后插入的撞 _id, 改为读先插入的那条 (见 link).

以后做 "账号绑定" (同一个人的 GitHub 和手机号算一个用户) 就是往这里多插一条, user_id 指向同一个人.
"""

from datetime import datetime

from pymongo.errors import DuplicateKeyError

from app.core.db import Database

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


async def list_for_user(db: Database, user_id: str) -> list[dict[str, object]]:
    """一个用户的全部登录方式, 先绑的在前 (设置页「登录方式」). _id 里有完整手机号: 只给服务层用."""
    cursor = db[COLLECTION].find({"user_id": user_id}).sort([("created_at", 1), ("_id", 1)])
    return await cursor.to_list(None)


async def count_for_user(db: Database, user_id: str) -> int:
    return await db[COLLECTION].count_documents({"user_id": user_id})


async def move(db: Database, provider: str, account_id: str, from_user: str, to_user: str) -> bool:
    """把这个登录方式从 from_user 挪到 to_user (带条件: 还属于 from_user 才挪, 并发时只有一个成功)."""
    result = await db[COLLECTION].update_one(
        {"_id": account_key(provider, account_id), "user_id": from_user},
        {"$set": {"user_id": to_user}},
    )
    return result.modified_count == 1


async def unlink(db: Database, user_id: str, provider: str) -> int:
    """删掉这个用户某一种登录方式 (一种只会有一条), 返回删了几条."""
    result = await db[COLLECTION].delete_many({"user_id": user_id, "provider": provider})
    return result.deleted_count


async def ensure_indexes(db: Database) -> None:
    # 按用户列出他所有的登录方式 (以后的账号绑定页, 删除账号时一起删)
    await db[COLLECTION].create_index("user_id")
