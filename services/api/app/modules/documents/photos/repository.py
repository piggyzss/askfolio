"""照片页的数据访问层: photo_pages 集合, 一页照片一条.

    _id, owner_id, kb_id, sha256 (处理后的 JPEG 的指纹), data (JPEG 字节), width, height, sharpness,
    text (识别出来的文字, 只识别一次), model,
    doc_id / page_no (确认放进知识库后才有: 属于哪份文档的第几页, 从 1 数),
    draft_expires_at (还没确认时的过期时间, 到点由 TTL 索引清掉; 确认后去掉这个字段),
    deleted / deleted_at (软删除, 和文档原件同一套: 见 core/soft_delete.py), created_at

两种状态:
  草稿    识别好了, 用户还在逐页确认. 用户中途放弃了, draft_expires_at 到了自动清掉
  已确认  属于一份文档 (doc_id). 它们就是这份文档的「原件」: 查看原文时对照照片, 文档删了跟着软删
"""

from datetime import UTC, datetime, timedelta

from bson import ObjectId
from bson.errors import InvalidId

from app.core.db import Database, MongoDoc
from app.core.soft_delete import ALIVE, deleted_fields, ensure_ttl_index

COLLECTION = "photo_pages"


def _oid(page_id: str) -> ObjectId | None:
    try:
        return ObjectId(page_id)
    except (InvalidId, TypeError):
        return None


async def insert_draft(
    db: Database,
    *,
    owner_id: str,
    kb_id: str,
    sha256: str,
    data: bytes,
    width: int,
    height: int,
    sharpness: float,
    text: str,
    model: str,
    draft_hours: int,
) -> MongoDoc:
    now = datetime.now(UTC)
    row: MongoDoc = {
        "_id": ObjectId(),
        "owner_id": owner_id,
        "kb_id": kb_id,
        "sha256": sha256,
        "data": data,
        "width": width,
        "height": height,
        "sharpness": sharpness,
        "text": text,
        "model": model,
        "doc_id": None,
        "page_no": None,
        "draft_expires_at": now + timedelta(hours=draft_hours),
        "deleted": False,
        "created_at": now,
    }
    await db[COLLECTION].insert_one(row)
    return row


async def find_draft_by_hash(db: Database, owner_id: str, kb_id: str, sha256: str) -> MongoDoc | None:
    """同一张照片再传一次 (网络重试, 用户点了两下): 用已经识别好的草稿, 不再花钱识别."""
    return await db[COLLECTION].find_one(
        {"owner_id": owner_id, "kb_id": kb_id, "sha256": sha256, "doc_id": None, **ALIVE},
        {"data": 0},
    )


async def drafts(db: Database, owner_id: str, kb_id: str, page_ids: list[str]) -> list[MongoDoc]:
    """确认时取这几页草稿 (不带图片字节). 不是这个人的、不在这个知识库的、已经放进文档的、过期的都取不到."""
    oids = [o for o in (_oid(i) for i in page_ids) if o is not None]
    cursor = db[COLLECTION].find(
        {"_id": {"$in": oids}, "owner_id": owner_id, "kb_id": kb_id, "doc_id": None, **ALIVE},
        {"data": 0},
    )
    return [row async for row in cursor]


async def attach(db: Database, doc_id: str, page_ids: list[str]) -> None:
    """草稿 → 文档的第 1, 2, 3... 页. 去掉过期时间: 从此跟着文档走."""
    for n, page_id in enumerate(page_ids, start=1):
        await db[COLLECTION].update_one(
            {"_id": ObjectId(page_id)},
            {"$set": {"doc_id": doc_id, "page_no": n}, "$unset": {"draft_expires_at": ""}},
        )


async def load_page(db: Database, doc_id: str, page_no: int) -> bytes | None:
    row = await db[COLLECTION].find_one({"doc_id": doc_id, "page_no": page_no, **ALIVE}, {"data": 1})
    return bytes(row["data"]) if row else None


async def count_since(db: Database, owner_id: str, since: datetime) -> int:
    """这个人从 since 起识别了几页 (每日上限用). 删掉的也算: 钱已经花了."""
    return await db[COLLECTION].count_documents({"owner_id": owner_id, "created_at": {"$gte": since}})


async def soft_delete_by_docs(db: Database, doc_ids: list[str]) -> None:
    """文档删了: 它的照片和原件一样只打标记, 保留期满由 TTL 清掉."""
    if doc_ids:
        await db[COLLECTION].update_many({"doc_id": {"$in": doc_ids}, **ALIVE}, {"$set": deleted_fields()})


async def ensure_indexes(db: Database) -> None:
    await ensure_ttl_index(db, COLLECTION)
    # 草稿到点自动清掉 (确认后这个字段被去掉, TTL 就不管它了)
    await db[COLLECTION].create_index("draft_expires_at", expireAfterSeconds=0, name="draft_ttl")
    await db[COLLECTION].create_index([("doc_id", 1), ("page_no", 1)])
    await db[COLLECTION].create_index([("owner_id", 1), ("kb_id", 1), ("sha256", 1)])
    await db[COLLECTION].create_index([("owner_id", 1), ("created_at", -1)])
