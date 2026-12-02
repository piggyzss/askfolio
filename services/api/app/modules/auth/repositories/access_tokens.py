"""个人访问令牌: 给 Claude Code / Cursor 这类外部工具用的长期凭证 (MCP, docs/ideas/agent/mcp.md).

    { _id: "pat_xxx", user_id, name, prefix: "afp_Ab3d…", hash: <令牌的 sha256>, created_at, last_used_at }

令牌原文只在生成的那一刻给用户看一次, 库里只存哈希 (泄露数据库也拿不到能用的令牌).
prefix 是令牌开头几个字符, 让用户在列表里认出是哪一个. 撤销 = 删掉这条.
"""

from datetime import datetime, timedelta

from app.core.db import Database

COLLECTION = "access_tokens"

# 最后使用时间多久更新一次: 每个请求都写一次数据库没必要, 精确到分钟够看
_TOUCH_EVERY = timedelta(minutes=5)


async def insert(
    db: Database,
    token_id: str,
    *,
    user_id: str,
    name: str,
    prefix: str,
    token_hash: str,
    now: datetime,
) -> dict[str, object]:
    doc: dict[str, object] = {
        "_id": token_id,
        "user_id": user_id,
        "name": name,
        "prefix": prefix,
        "hash": token_hash,
        "created_at": now,
        "last_used_at": None,
    }
    await db[COLLECTION].insert_one(doc)
    return doc


async def list_for_user(db: Database, user_id: str) -> list[dict[str, object]]:
    cursor = (
        db[COLLECTION]
        .find({"user_id": user_id}, {"hash": 0})
        .sort([("created_at", -1), ("_id", -1)])
    )
    return await cursor.to_list(None)


async def count_for_user(db: Database, user_id: str) -> int:
    return await db[COLLECTION].count_documents({"user_id": user_id})


async def delete(db: Database, user_id: str, token_id: str) -> bool:
    result = await db[COLLECTION].delete_one({"_id": token_id, "user_id": user_id})
    return result.deleted_count == 1


async def resolve(db: Database, token_hash: str, now: datetime) -> tuple[str, str] | None:
    """令牌 → (令牌 id, 用户 id) (不存在 = None). 顺便更新最后使用时间 (隔一会儿才写一次)."""
    doc = await db[COLLECTION].find_one({"hash": token_hash}, {"user_id": 1, "last_used_at": 1})
    if doc is None:
        return None
    last = doc.get("last_used_at")
    if last is None or now - last.replace(tzinfo=now.tzinfo) > _TOUCH_EVERY:
        await db[COLLECTION].update_one({"_id": doc["_id"]}, {"$set": {"last_used_at": now}})
    return str(doc["_id"]), str(doc["user_id"])


async def ensure_indexes(db: Database) -> None:
    await db[COLLECTION].create_index("hash", unique=True)
    await db[COLLECTION].create_index("user_id")
