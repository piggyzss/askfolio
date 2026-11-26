"""用户上传的头像图片: 每人一张, 新的覆盖旧的.

    { _id: <用户 id>, data: <图片字节>, content_type: "image/webp", version: 3, updated_at }

图片在浏览器 / 手机上已经裁成正方形, 缩到 256 像素 (几十 KB),
直接存在 MongoDB 里, 不需要另外的对象存储.
version 每上传一次加一: 头像地址带上它 (?v=3), 换了图浏览器不会拿缓存里的旧图.
"""

from datetime import datetime

from bson import Binary
from pymongo import ReturnDocument

from app.core.db import Database

COLLECTION = "user_avatars"


async def save(db: Database, user_id: str, data: bytes, content_type: str, now: datetime) -> int:
    """存一张新头像, 返回新的 version."""
    doc = await db[COLLECTION].find_one_and_update(
        {"_id": user_id},
        {
            "$set": {"data": Binary(data), "content_type": content_type, "updated_at": now},
            "$inc": {"version": 1},
        },
        upsert=True,
        return_document=ReturnDocument.AFTER,
    )
    assert doc is not None
    return int(doc["version"])


async def load(db: Database, user_id: str) -> tuple[bytes, str] | None:
    doc = await db[COLLECTION].find_one({"_id": user_id})
    return (bytes(doc["data"]), str(doc["content_type"])) if doc else None


async def delete(db: Database, user_id: str) -> None:
    await db[COLLECTION].delete_one({"_id": user_id})


async def ensure_indexes(db: Database) -> None:
    """_id 就是用户 id, 不用另建索引."""
