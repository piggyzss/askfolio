"""文档的数据访问层。

建模决策一：文件内容放哪？—— **引用，不嵌入**

  documents       元数据：文件名、大小、状态……（几百字节）
  document_blobs  原始字节，_id 和 documents._id 相同（最大 5MB）

  如果把字节嵌进 documents，列表页「显示 20 个文档的文件名和状态」就要把 20 份文件
  全部从磁盘读出来、走网络传给 API —— 只为了丢掉它们。
  判断嵌入还是引用，问的是：**读这条数据的场景里，有多少是需要这块内容的？**
  文件内容只有后台索引任务读一次，列表/详情页永远不需要，所以拆出去。
  （另外 Mongo 单个文档上限 16MB，嵌入会让这个上限变成文件大小上限。）

建模决策二：owner_id 冗余到每个文档上

  kb_id 已经能推出 owner，但查询时带上 owner_id 能让「数据隔离」在同一次查询里完成，
  不依赖调用方先查过知识库。Day 6 检索时这一点是必需的（见 architecture.md）。

建模决策三：(kb_id, sha256) 唯一索引

  同一个文件重复上传到同一个知识库，数据库层面就拒绝第二条。这是上传接口幂等的基础。
"""

from datetime import UTC, datetime

from bson import ObjectId

from app.db import Database, MongoDoc, parse_object_id
from app.models import Document, DocumentStatus

COLLECTION = "documents"
BLOBS = "document_blobs"


def _to_model(doc: MongoDoc) -> Document:
    return Document(
        id=str(doc["_id"]),
        kb_id=doc["kb_id"],
        owner_id=doc["owner_id"],
        filename=doc["filename"],
        content_type=doc["content_type"],
        size_bytes=doc["size_bytes"],
        status=doc["status"],
        error=doc.get("error"),
        char_count=doc.get("char_count"),
        created_at=doc["created_at"],
        updated_at=doc["updated_at"],
    )


async def insert(db: Database, doc: MongoDoc) -> Document:
    """插入一条文档元数据。撞上 (kb_id, sha256) 唯一索引时抛 DuplicateKeyError，由调用方处理。"""
    await db[COLLECTION].insert_one(doc)
    return _to_model(doc)


async def find_by_hash(db: Database, owner_id: str, kb_id: str, sha256: str) -> Document | None:
    doc = await db[COLLECTION].find_one({"owner_id": owner_id, "kb_id": kb_id, "sha256": sha256})
    return _to_model(doc) if doc else None


async def get(db: Database, owner_id: str, doc_id: str) -> Document | None:
    oid = parse_object_id(doc_id)
    if oid is None:
        return None
    doc = await db[COLLECTION].find_one({"_id": oid, "owner_id": owner_id})
    return _to_model(doc) if doc else None


async def list_by_kb(db: Database, owner_id: str, kb_id: str) -> list[Document]:
    """排序同样带 _id 做决胜字段，理由见 knowledge_bases.list_by_owner。"""
    cursor = (
        db[COLLECTION]
        .find({"owner_id": owner_id, "kb_id": kb_id})
        .sort([("created_at", -1), ("_id", -1)])
    )
    return [_to_model(doc) async for doc in cursor]


async def set_status(
    db: Database,
    doc_id: str,
    status: DocumentStatus,
    *,
    error: str | None = None,
    char_count: int | None = None,
) -> None:
    """更新文档的用户可见状态。只由任务系统调用，所以不带 owner_id。"""
    fields: MongoDoc = {"status": status, "error": error, "updated_at": datetime.now(UTC)}
    if char_count is not None:
        fields["char_count"] = char_count
    await db[COLLECTION].update_one({"_id": ObjectId(doc_id)}, {"$set": fields})


async def save_blob(db: Database, doc_id: ObjectId, owner_id: str, data: bytes) -> None:
    await db[BLOBS].insert_one({"_id": doc_id, "owner_id": owner_id, "data": data})


async def load_blob(db: Database, doc_id: str) -> bytes | None:
    doc = await db[BLOBS].find_one({"_id": ObjectId(doc_id)})
    return bytes(doc["data"]) if doc else None


async def delete_blob(db: Database, doc_id: ObjectId) -> None:
    await db[BLOBS].delete_one({"_id": doc_id})


async def ensure_indexes(db: Database) -> None:
    """两个索引，对应两种访问模式。

    1. 列表页：等值 owner_id + kb_id，按 created_at 排序。
       字段顺序遵循 ESR 规则 —— Equality（等值）在前，Sort（排序）在后。
       反过来排，Mongo 就得先把所有文档按时间扫一遍再挑出这个知识库的（见 day02 的 explain 实验）。
    2. 去重：同一知识库内 sha256 唯一。owner_id 不在里面 —— kb_id 本身已经属于唯一的 owner。
    """
    await db[COLLECTION].create_index(
        [("owner_id", 1), ("kb_id", 1), ("created_at", -1), ("_id", -1)]
    )
    await db[COLLECTION].create_index([("kb_id", 1), ("sha256", 1)], unique=True)
