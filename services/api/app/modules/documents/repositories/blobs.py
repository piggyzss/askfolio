"""原始文件存在哪: 一个接口, 现在只有 MongoDB 一种实现 (docs/ideas/engineering/upload-storage.md 第三节).

    save(db, doc_id, owner_id, data)   上传时存一份
    load(db, doc_id)                   索引任务、查看原文件时取
    delete(db, doc_id)                 上传中途失败时撤销 (硬删)
    soft_delete(db, doc_ids)           删文档、删知识库时只打标记, 保留期过了再清
    purge(db, doc_ids)                 注销账号时硬删 (连软删除、还在保留期里的一起)

为什么现在就收成一个接口: 以后大文件要改成浏览器直传对象存储 (Cloudflare R2, 和 S3 一样的接口),
原文件就不在 MongoDB 里了. 到时只加一个 R2BlobStore, 上传流程从一步变三步; 索引任务、删除逻辑只认这个接口,
不用跟着改. 调用的地方都从 store() 取, 不直接碰 document_blobs 集合 (别的模块经 documents/api.py).

db 参数留着: MongoDB 的实现要它; 存储桶的实现用不上, 照收不误.
"""

from typing import Protocol

from bson import ObjectId

from app.core.db import Database
from app.core.soft_delete import ALIVE, deleted_fields, ensure_ttl_index
from app.modules.documents.photos import repository as photo_repo

BLOBS = "document_blobs"  # _id 和 documents 集合里那条文档相同


class BlobStore(Protocol):
    async def save(self, db: Database, doc_id: str, owner_id: str, data: bytes) -> None: ...

    async def load(self, db: Database, doc_id: str) -> bytes | None: ...

    async def delete(self, db: Database, doc_id: str) -> None: ...

    async def soft_delete(self, db: Database, doc_ids: list[str]) -> None: ...

    async def purge(self, db: Database, doc_ids: list[str]) -> None: ...


class MongoBlobStore:
    """原文件存在 document_blobs 集合里 (一个文件一条, 单条最大 16MB; 现在上传上限是 4MB, 卡在 Vercel)."""

    async def save(self, db: Database, doc_id: str, owner_id: str, data: bytes) -> None:
        await db[BLOBS].insert_one(
            {"_id": ObjectId(doc_id), "owner_id": owner_id, "data": data, "deleted": False}
        )

    async def load(self, db: Database, doc_id: str) -> bytes | None:
        """取原始字节. 不过滤 deleted: 调用方 (索引任务, 查看接口) 都已经先确认过文档本身存在且没被删除."""
        doc = await db[BLOBS].find_one({"_id": ObjectId(doc_id)})
        return bytes(doc["data"]) if doc else None

    async def delete(self, db: Database, doc_id: str) -> None:
        await db[BLOBS].delete_one({"_id": ObjectId(doc_id)})

    async def soft_delete(self, db: Database, doc_ids: list[str]) -> None:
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

    async def purge(self, db: Database, doc_ids: list[str]) -> None:
        """硬删, 不管有没有软删除过. 照片不在这里删: 注销账号时按 owner_id 另删 (auth/repositories/user_data.py)."""
        if doc_ids:
            await db[BLOBS].delete_many({"_id": {"$in": [ObjectId(i) for i in doc_ids]}})


async def ensure_indexes(db: Database) -> None:
    """软删除的 TTL 清理 (和 documents 集合一样, 保留期过了自动清掉)."""
    await ensure_ttl_index(db, BLOBS)


_STORE: BlobStore = MongoBlobStore()


def store() -> BlobStore:
    """现在用哪一种. 以后按配置 (比如 ASKFOLIO_BLOB_STORE=r2) 选."""
    return _STORE
