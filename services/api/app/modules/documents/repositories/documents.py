"""文档的数据访问层.

建模决策一: 文件内容放哪? - **引用, 不嵌入**

  documents       元数据: 文件名, 大小, 状态... (几百字节)
  document_blobs  原始字节, _id 和 documents._id 相同 (最大 5MB)

  如果把字节嵌进 documents, 列表页 "显示 20 个文档的文件名和状态" 就要把 20 份文件
  全部从磁盘读出来, 走网络传给 API - 只为了丢掉它们.
  判断嵌入还是引用, 问的是: **读这条数据的场景里, 有多少是需要这块内容的? **
  文件内容只有后台索引任务读一次, 列表/详情页永远不需要, 所以拆出去.
  (另外 Mongo 单个文档上限 16MB, 嵌入会让这个上限变成文件大小上限.)

建模决策二: owner_id 冗余到每个文档上

  kb_id 已经能推出 owner, 但查询时带上 owner_id 能让 "数据隔离" 在同一次查询里完成,
  不依赖调用方先查过知识库. Day 6 检索时这一点是必需的 (见 architecture.md).

建模决策三: (kb_id, sha256) 唯一索引

  同一个文件重复上传到同一个知识库, 数据库层面就拒绝第二条. 这是上传接口幂等的基础.
  软删除之后它是**部分索引**: 只约束 deleted: false 的记录, 删掉的文件可以重新上传.

读权限: 这里的查询只按 kb_id / _id 找, 不再带 owner_id - 公开知识库的文档别人也能读.
"能不能读这个知识库" 由 service 层先用 knowledge_bases.get_readable 判断;
"能不能写" 用 get_owned, 并且写操作的查询本身也带 owner_id, 双保险.
"""

from datetime import UTC, datetime

from bson import ObjectId

from app.core.db import Database, MongoDoc, parse_object_id
from app.core.soft_delete import ALIVE, deleted_fields, ensure_ttl_index
from app.modules.documents.photos import repository as photo_repo
from app.modules.documents.schemas import Document, DocumentStatus, IndexStats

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
        stats=doc.get("stats"),
        created_at=doc["created_at"],
        updated_at=doc["updated_at"],
    )


def new_id() -> str:
    """预先生成文档 id: blob 和元数据共用一个 _id, 且 blob 要先写 (见 upload)."""
    return str(ObjectId())


async def insert(
    db: Database,
    doc_id: str,
    *,
    kb_id: str,
    owner_id: str,
    filename: str,
    content_type: str,
    size_bytes: int,
    sha256: str,
) -> Document:
    """插入一条 pending 状态的文档元数据.

    撞上 (kb_id, sha256) 唯一索引时抛 DuplicateKeyError, 由调用方处理.
    """
    now = datetime.now(UTC)
    doc: MongoDoc = {
        "_id": ObjectId(doc_id),
        "kb_id": kb_id,
        "owner_id": owner_id,
        "filename": filename,
        "content_type": content_type,
        "size_bytes": size_bytes,
        "sha256": sha256,
        "status": "pending",
        "deleted": False,
        "error": None,
        "stats": None,
        "created_at": now,
        "updated_at": now,
    }
    await db[COLLECTION].insert_one(doc)
    return _to_model(doc)


async def find_by_hash(db: Database, owner_id: str, kb_id: str, sha256: str) -> Document | None:
    doc = await db[COLLECTION].find_one(
        {"owner_id": owner_id, "kb_id": kb_id, "sha256": sha256, **ALIVE}
    )
    return _to_model(doc) if doc else None


async def get(db: Database, doc_id: str) -> Document | None:
    """按 id 取文档 (不判断权限). 调用方必须再检查它所在的知识库是否可读 / 可写."""
    oid = parse_object_id(doc_id)
    if oid is None:
        return None
    doc = await db[COLLECTION].find_one({"_id": oid, **ALIVE})
    return _to_model(doc) if doc else None


async def filenames(db: Database, doc_ids: list[str]) -> dict[str, str]:
    """还在的 (没删的) 文档: id → 文件名. 引用的来源要显示文件名, 也靠它判断引用的文档删了没有."""
    oids = [oid for oid in map(parse_object_id, doc_ids) if oid is not None]
    if not oids:
        return {}
    cursor = db[COLLECTION].find({"_id": {"$in": oids}, **ALIVE}, {"filename": 1})
    return {str(d["_id"]): d["filename"] async for d in cursor}


async def list_by_kb(db: Database, kb_id: str) -> list[Document]:
    """排序同样带 _id 做决胜字段, 理由见 knowledge_bases.list_by_owner."""
    cursor = (
        db[COLLECTION]
        .find({"kb_id": kb_id, **ALIVE})
        .sort([("created_at", -1), ("_id", -1)])
    )
    return [_to_model(doc) async for doc in cursor]


async def count_by_status(db: Database, kb_id: str) -> dict[DocumentStatus, int]:
    """一个知识库里各状态的文档数, 例如 {"ready": 2, "failed": 1}. 没有的状态不出现.

    在数据库里分组计数, 不把整个文档列表读出来再数 - 提问时只需要这几个数字.
    """
    pipeline = [
        {"$match": {"kb_id": kb_id, **ALIVE}},
        {"$group": {"_id": "$status", "n": {"$sum": 1}}},
    ]
    return {row["_id"]: row["n"] async for row in await db[COLLECTION].aggregate(pipeline)}


async def soft_delete(db: Database, owner_id: str, doc_id: str) -> bool:
    """软删除一个文档的元数据. 查询带 owner_id: 只有主人能删."""
    oid = parse_object_id(doc_id)
    if oid is None:
        return False
    result = await db[COLLECTION].update_one(
        {"_id": oid, "owner_id": owner_id, **ALIVE}, {"$set": deleted_fields()}
    )
    return result.modified_count == 1


async def soft_delete_by_kb(db: Database, kb_id: str) -> list[str]:
    """删除知识库时级联: 软删除它下面所有文档.

    返回的是这个知识库下**所有**文档的 id (包括之前已经删过的), 用来继续清理 blob 和任务.
    为什么不只返回这次新删的: 如果上次删除崩在 "文档删了, blob 还没删" 之后,
    重试时已经没有活着的文档了 - 只返回新删的, 那些 blob 就永远不会被标记, 也永远不会被 TTL 清掉.
    """
    ids = [str(d["_id"]) async for d in db[COLLECTION].find({"kb_id": kb_id}, {"_id": 1})]
    await db[COLLECTION].update_many({"kb_id": kb_id, **ALIVE}, {"$set": deleted_fields()})
    return ids


async def soft_delete_blobs(db: Database, doc_ids: list[str]) -> None:
    """原始文件也只打标记: 保留期内数据还在, 需要时可以用脚本恢复; 到期由 TTL 索引清掉.

    只标记还没标记过的: 已经删过的保持原来的 deleted_at, 保留期不会被重置.
    """
    if doc_ids:
        await db[BLOBS].update_many(
            {"_id": {"$in": [ObjectId(i) for i in doc_ids]}, **ALIVE},
            {"$set": deleted_fields()},
        )
    # 拍照上传的文档, 原件是几张照片: 和原文件一起软删 (删文档、删知识库都走这里)
    await photo_repo.soft_delete_by_docs(db, doc_ids)


async def set_status(
    db: Database,
    doc_id: str,
    status: DocumentStatus,
    *,
    error: str | None = None,
    stats: IndexStats | None = None,
    only_if: DocumentStatus | None = None,
) -> bool:
    """更新文档的用户可见状态. 只由任务系统调用, 所以不带 owner_id.

    only_if: 只有当前状态是它时才改 (条件更新, 原子). 返回是否真的改了.
    """
    fields: MongoDoc = {"status": status, "error": error, "updated_at": datetime.now(UTC)}
    if stats is not None:
        fields["stats"] = stats.model_dump()
    query: MongoDoc = {"_id": ObjectId(doc_id)}
    if only_if is not None:
        query["status"] = only_if
    result = await db[COLLECTION].update_one(query, {"$set": fields})
    return result.modified_count == 1


async def save_blob(db: Database, doc_id: str, owner_id: str, data: bytes) -> None:
    await db[BLOBS].insert_one(
        {"_id": ObjectId(doc_id), "owner_id": owner_id, "data": data, "deleted": False}
    )


async def load_blob(db: Database, doc_id: str) -> bytes | None:
    """取原始字节. 不过滤 deleted: 调用方 (索引任务, 查看接口) 都已经先确认过文档本身存在且没被删除."""
    doc = await db[BLOBS].find_one({"_id": ObjectId(doc_id)})
    return bytes(doc["data"]) if doc else None


async def delete_blob(db: Database, doc_id: str) -> None:
    await db[BLOBS].delete_one({"_id": ObjectId(doc_id)})


DEDUP_INDEX = "kb_id_sha256_alive_unique"


async def ensure_indexes(db: Database) -> None:
    """索引, 对应三种访问模式.

    1. 列表页: 等值 kb_id + deleted, 按 created_at 排序 (ESR: 等值在前, 排序在后).
    2. 去重: 同一知识库内, **没被删除的**文档 sha256 唯一 (部分唯一索引).
       owner_id 不在里面 - kb_id 本身已经属于唯一的 owner.
    3. 软删除的 TTL 清理 (documents 和 document_blobs 各一个).
    """
    for coll in (COLLECTION, BLOBS):
        await ensure_ttl_index(db, coll)

    await db[COLLECTION].create_index(
        [("kb_id", 1), ("deleted", 1), ("created_at", -1), ("_id", -1)]
    )
    await db[COLLECTION].create_index(
        [("kb_id", 1), ("sha256", 1)],
        unique=True,
        partialFilterExpression={"deleted": False},
        name=DEDUP_INDEX,
    )
