"""每人能存多少: 加新文档 (上传、网页导入、拍照) 之前检查一次 (2026-11-30).

为什么按子块数限, 不按文件大小 (MB) 限: 数据库里贵的是向量, 每个子块一个, 要常驻 Atlas 的内存;
子块数跟着文字量走, 和文件有几 MB 关系不大 (一份 4 MB 的扫描 PDF 可能只有十页字).
对用户说 "页": 子块数除以 CHUNKS_PER_PAGE. 上限在配置里 (max_documents_per_user / max_chunks_per_user).

只在 "加之前" 检查, 不在处理完以后再拦: 最后一份可能让总量略超上限 (一份文件最多 4 MB),
换来的是用户不会遇到 "传上去、处理了半天、最后告诉你超了" 的情况. 超了以后只是不能再加, 已有的照常用.
"""

from app.core.config import get_settings
from app.core.db import Database
from app.core.errors import StorageLimitReachedError, quota_details
from app.modules.documents.repositories import documents as doc_repo

# 一页约多少个子块: 一页英文约 650 token, 子块最多 400 token (rag/splitter.py), 平均约 2 个
CHUNKS_PER_PAGE = 2


async def require_room(db: Database, owner_id: str) -> None:
    """还能再加一份文档吗. 不能就抛 StorageLimitReachedError (403). details 里是统一的 quota
    (kind = stored_documents / stored_pages, 见 docs/ideas/platform/quota-notice.md), 另外留着顶层的 kind / used / limit (前端早先读的)."""
    s = get_settings()
    # 公共知识库的文档挂在平台名下 (public_library_owner, 不是真的用户): 每人的存储上限管的是用户, 平台建库不受它限
    if owner_id == s.public_library_owner:
        return
    docs, chunks = await doc_repo.usage(db, owner_id)
    if s.max_documents_per_user and docs >= s.max_documents_per_user:
        raise StorageLimitReachedError(
            f"document limit reached ({docs}/{s.max_documents_per_user})",
            details={"kind": "documents", "used": docs}
            | quota_details("stored_documents", limit=s.max_documents_per_user, used=docs),
        )
    if s.max_chunks_per_user and chunks >= s.max_chunks_per_user:
        raise StorageLimitReachedError(
            f"page limit reached ({chunks}/{s.max_chunks_per_user} chunks)",
            details={"kind": "pages", "used": chunks // CHUNKS_PER_PAGE}
            | quota_details(
                "stored_pages",
                limit=s.max_chunks_per_user // CHUNKS_PER_PAGE,
                used=chunks // CHUNKS_PER_PAGE,
            ),
        )
