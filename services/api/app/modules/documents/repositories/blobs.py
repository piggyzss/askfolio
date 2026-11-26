"""原始文件存在哪: 一个接口, 现在只有 MongoDB 一种实现 (docs/ideas/engineering/upload-storage.md 第三节).

    save(db, doc_id, owner_id, data)   上传时存一份
    load(db, doc_id)                   索引任务、查看原文件时取
    delete(db, doc_id)                 上传中途失败时撤销 (硬删)
    soft_delete(db, doc_ids)           删文档、删知识库时只打标记, 保留期过了再清

为什么现在就收成一个接口: 以后大文件要改成浏览器直传对象存储 (Cloudflare R2, 和 S3 一样的接口),
原文件就不在 MongoDB 里了. 到时只加一个 R2BlobStore, 上传流程从一步变三步; 索引任务、删除逻辑只认这个接口,
不用跟着改. 调用的地方都从 store() 取, 不直接碰 repository 里的 document_blobs.

db 参数留着: MongoDB 的实现要它; 存储桶的实现用不上, 照收不误.
"""

from typing import Protocol

from app.core.db import Database
from app.modules.documents.repositories import documents as doc_repo


class BlobStore(Protocol):
    async def save(self, db: Database, doc_id: str, owner_id: str, data: bytes) -> None: ...

    async def load(self, db: Database, doc_id: str) -> bytes | None: ...

    async def delete(self, db: Database, doc_id: str) -> None: ...

    async def soft_delete(self, db: Database, doc_ids: list[str]) -> None: ...


class MongoBlobStore:
    """原文件存在 document_blobs 集合里 (一个文件一条, 单条最大 16MB; 现在上传上限是 4MB, 卡在 Vercel)."""

    async def save(self, db: Database, doc_id: str, owner_id: str, data: bytes) -> None:
        await doc_repo.save_blob(db, doc_id, owner_id, data)

    async def load(self, db: Database, doc_id: str) -> bytes | None:
        return await doc_repo.load_blob(db, doc_id)

    async def delete(self, db: Database, doc_id: str) -> None:
        await doc_repo.delete_blob(db, doc_id)

    async def soft_delete(self, db: Database, doc_ids: list[str]) -> None:
        await doc_repo.soft_delete_blobs(db, doc_ids)


_STORE: BlobStore = MongoBlobStore()


def store() -> BlobStore:
    """现在用哪一种. 以后按配置 (比如 ASKFOLIO_BLOB_STORE=r2) 选."""
    return _STORE
