"""文档的领域服务: 上传 / 列表 / 详情 / 查看内容 / 重试 / 删除.

权限和知识库是同一套规则 (knowledge_bases/service.py):
  读 (列表, 详情, 内容) - 所在知识库可读: 主人, 或公开知识库的访客
  写 (上传, 重试, 删除) - 只有主人
按 id 取单个文档时同样分成两个函数: _readable_document / _owned_document.

为什么 Day 2 开始多出一层 services/?
  上传要协调四件事: 校验知识库归属 → 存原始字节 → 写元数据 + 计数 → 入队索引任务.
  这些编排逻辑放路由里, 路由就不只做 HTTP 了; 放某个 repository 里, 它就得认识别的集合.
  所以: repository 负责和数据库打交道, service 负责 编排.
"""

import hashlib
import re
from pathlib import PurePath
from urllib.parse import unquote

from pymongo.errors import DuplicateKeyError

from app.core import cleanup
from app.core.config import get_settings
from app.core.db import Database
from app.core.errors import (
    DocumentNotFoundError,
    DocumentNotRetryableError,
    DocumentTooLongError,
    FileTooLargeError,
    KnowledgeBaseNotFoundError,
    UnsupportedFileTypeError,
    quota_details,
)
from app.modules.documents.index.repositories import chunks as chunk_repo
from app.modules.documents.index.repositories import texts as text_repo
from app.modules.documents.index.services.cleanup import delete_index_data
from app.modules.documents.jobs import repository as job_repo
from app.modules.documents.jobs.repository import INDEX_JOB
from app.modules.documents.photos import service as photo_service
from app.modules.documents.photos.service import PHOTOS_CONTENT_TYPE
from app.modules.documents.repositories import blobs
from app.modules.documents.repositories import documents as doc_repo
from app.modules.documents.schemas import Document, DocumentContent, ParentChunkSpan, WebSource
from app.modules.documents.services import storage
from app.modules.knowledge_bases import api as knowledge_bases
from app.modules.knowledge_bases.api import KbCheck, require_owned, require_readable
from app.rag import parser

# 支持哪些格式由 rag/parser 的 FORMATS 决定 (加格式只改那里): 按扩展名决定类型,
# **不信任**客户端传的 Content-Type - 那是请求方随便填的
ALLOWED_EXTENSIONS = [f.extension for f in parser.FORMATS]

# 文档抽屉最多显示这么多字符: 再多页面会卡, 查看也只需要看个大概
MAX_VIEW_CHARS = 200_000


def _not_found(doc_id: str) -> DocumentNotFoundError:
    return DocumentNotFoundError(f"document {doc_id} not found")


async def _document(db: Database, user_id: str, doc_id: str, check: KbCheck) -> Document:
    """按 id 取文档, 并用知识库的权限规则 (check) 检查它所在的知识库.

    权限只在 knowledge_bases/service.py 判断, 这里不自己比较 owner_id:
    规则以后变了 (比如加协作者), 只改一处.
    知识库不可见时报的是 "文档不存在", 不泄露 "这个文档 id 存在".
    """
    document = await doc_repo.get(db, doc_id)
    if document is None:
        raise _not_found(doc_id)
    try:
        await check(db, user_id, document.kb_id)
    except KnowledgeBaseNotFoundError:
        raise _not_found(doc_id) from None
    return document


async def _readable_document(db: Database, user_id: str, doc_id: str) -> Document:
    return await _document(db, user_id, doc_id, require_readable)


async def _owned_document(db: Database, user_id: str, doc_id: str) -> Document:
    return await _document(db, user_id, doc_id, require_owned)


# 核心逻辑: 上传
_PERCENT = re.compile(r"%[0-9A-Fa-f]{2}")


def readable_filename(name: str) -> str:
    """有的客户端会把文件名编码后再传, 还原成能看懂的.

    比如 iOS 选的中文文件名: 完整.md 传上来是 %E5%AE%8C%E6%95%B4.md.

    只在名字里有 %XX 且整体能按 UTF-8 解开时才还原; 解不开 (本来就带 % 的普通名字) 就原样用.
    """
    if not _PERCENT.search(name):
        return name
    try:
        return unquote(name, errors="strict")
    except UnicodeDecodeError:
        return name


def _check_document_chars(chars: int) -> None:
    """正文字数超过上限 (max_document_chars) 就抛 DocumentTooLongError. 上传纯文本 (包括导入的网页) 时当场查."""
    limit = get_settings().max_document_chars
    if chars > limit:
        raise DocumentTooLongError(
            f"too much text ({chars:,} characters, the limit is {limit:,})",
            details=quota_details("document_chars", limit=limit, used=chars),
        )


async def upload(
    db: Database,
    owner_id: str,
    kb_id: str,
    filename: str,
    data: bytes,
    *,
    max_bytes: int,
    source: WebSource | None = None,
) -> tuple[Document, bool]:
    """上传一个文档. 返回 (文档, 是否新建). source: 从网页导入时记着来源 (services/web_import.py).

    幂等: 同一个文件 (按内容 hash) 重复上传到同一个知识库, 返回已有的那条, 不新建.

    写入顺序是刻意的 - Mongo 单机没有跨集合事务, 四次写入不是 "要么全成功, 要么全不做",
    所以要逐个推演 "崩在每一步之后, 会留下什么":
      ① blob     留下一个没人引用的 blob, 浪费点空间, 无害
      ② 元数据   文档卡在 pending, 没有任务 - 用户再传一次同一个文件,
                 走 "已存在" 分支, 那里会补一次 enqueue, 自愈
      ③ 计数 +1  同上, 再传一次就能自愈
      ④ 入队
    反过来先写元数据后写 blob, 崩溃就会留下一个 "指向不存在内容" 的文档, 任务必然失败.

    返回的文档是 status=pending: 用户拿到的只是 "已收到", 真正的处理在后台 worker 里.
    """
    # ----------- step1: 知识库存不存在, 是不是属于该user -----------
    await require_owned(db, owner_id, kb_id)

    # ----------- step2: 文件名, 类型, 大小校验 -----------
    name = PurePath(readable_filename(filename)).name.strip()[:255]  # 去掉客户端可能带上的路径
    fmt = parser.by_extension(PurePath(name).suffix)
    if not name or fmt is None:
        raise UnsupportedFileTypeError(
            f"only {', '.join(ALLOWED_EXTENSIONS)} files are supported",
            details={"allowed": ALLOWED_EXTENSIONS},
        )
    # 二进制格式看文件头: 改了扩展名的假文件 (比如 .txt 改成 .pdf) 在这里就拒掉, 不等到解析才失败
    if not fmt.looks_valid(data):
        raise UnsupportedFileTypeError(
            f"file content is not a valid {fmt.extension} file",
            details={"allowed": ALLOWED_EXTENSIONS},
        )
    content_type = fmt.content_type
    if len(data) > max_bytes:
        raise FileTooLargeError(
            f"file exceeds {max_bytes} bytes",
            details=quota_details("file_size", limit=max_bytes, used=len(data), max_bytes=max_bytes),
        )
    # 纯文本 (md / txt) 现在就能数出字数: 超了马上告诉用户, 不用等入库处理到一半才失败.
    # PDF / Word 要解析才知道, 还是在入库任务里查 (index/services/indexing.py)
    if content_type.startswith("text/"):
        _check_document_chars(len(data.decode("utf-8", errors="ignore")))

    # ----------- step3: 幂等, 同一个文件不重复入库 -----------
    # 用文件内容算出一个 sha256 指纹 (文件名不同但内容相同, 也算同一个文件)
    sha256 = hashlib.sha256(data).hexdigest()

    # 先查一次是**优化** (大多数重复上传在这里就返回了, 不用写 blob).
    # 真正的保证是下面 insert 撞唯一索引 - 两个并发请求可能同时查到 "不存在".
    existing = await doc_repo.find_by_hash(db, owner_id, kb_id, sha256)
    if existing is not None:
        # enqueue 本身也是幂等的: 不会产生两个任务, 也不会把正在执行的任务重置成排队状态
        await job_repo.enqueue(db, INDEX_JOB, existing.id, owner_id)
        return existing, False

    # 存满了不能再加新的 (services/storage.py). 放在去重之后: 重复上传已有的文件不占新的额度, 照常返回
    await storage.require_room(db, owner_id)

    # ----------- step4: 按固定顺序写入 (blob → 元数据 → 计数 → 入队) -----------
    # id 在插入前生成: blob 和文档用同一个 id 关联
    doc_id = doc_repo.new_id()
    await blobs.store().save(db, doc_id, owner_id, data)
    try:
        document = await doc_repo.insert(
            db,
            doc_id,
            kb_id=kb_id,
            owner_id=owner_id,
            filename=name,
            content_type=content_type,
            size_bytes=len(data),
            sha256=sha256,
            source=source,
        )
    except DuplicateKeyError:
        # 并发上传了同一个文件, 另一个请求先插进去了. 清掉自己的 blob, 返回对方那条.
        await blobs.store().delete(db, doc_id)
        winner = await doc_repo.find_by_hash(db, owner_id, kb_id, sha256)
        assert winner is not None
        return winner, False

    await knowledge_bases.increment_document_count(db, kb_id)
    # 对应 day02 文档流程图第 ⑦ 步 "jobs upsert" - 写入字段: status: "queued", attempts: 0 等
    await job_repo.enqueue(db, INDEX_JOB, document.id, owner_id)
    return document, True


async def list_documents(db: Database, user_id: str, kb_id: str) -> list[Document]:
    # 先确认知识库可读: 否则 "别人的私有知识库" 会返回一个空列表, 等于承认了这个 id 存在
    await require_readable(db, user_id, kb_id)
    return await doc_repo.list_by_kb(db, kb_id)


# 首页卡片显示 2 个文件名, 悬停 +N 再列最多 8 个 (apps/web 的 LibraryProgressCard)
RECENT_FILES_PER_KB = 10


async def recent_files(db: Database, user_id: str) -> dict[str, list[str]]:
    """自己每个知识库最新的几个文件名: 首页一次取完, 不用每个知识库再取一次文档列表."""
    owned = await knowledge_bases.list_owned(db, user_id)
    return await doc_repo.recent_filenames(db, [kb.id for kb in owned], RECENT_FILES_PER_KB)


async def get_document(db: Database, user_id: str, doc_id: str) -> Document:
    """前端靠它轮询状态."""
    return await _readable_document(db, user_id, doc_id)


async def get_document_content(db: Database, user_id: str, doc_id: str) -> DocumentContent:
    """文档抽屉: 和 "能看文档列表" 是同一条规则.

    显示的是索引时存下的规范文本 (document_texts): 页面上看到的, 就是被切分, 被检索的那份文本,
    引用的字符区间也指向它.
    还没有规范文本时 (还在排队, 或者是 Day 8 之前索引的 md / txt) 现场解析一次. 解析失败抛 422.
    """
    document = await _readable_document(db, user_id, doc_id)
    parsed = await text_repo.get(db, doc_id)
    if parsed is None:
        data = await blobs.store().load(db, doc_id)
        if data is None:
            raise _not_found(doc_id)
        parsed = await parser.parse_isolated(
            data, document.content_type, timeout=get_settings().parse_timeout_seconds
        )
    text = parsed.text
    return DocumentContent(
        id=document.id,
        filename=document.filename,
        content_type=document.content_type,
        text_format=parsed.text_format,
        pages=parsed.pages,
        text=text[:MAX_VIEW_CHARS],
        total_chars=len(text),
        truncated=len(text) > MAX_VIEW_CHARS,
    )


async def get_document_file(db: Database, user_id: str, doc_id: str) -> tuple[Document, bytes]:
    """原始文件 (PDF, Word 的原件视图用). 权限和查看文本一样: 主人, 或公开知识库的登录用户."""
    document = await _readable_document(db, user_id, doc_id)
    # 拍照上传的文档没有一个原文件 (原件是几张照片, 一页一页取: GET /documents/{id}/photos/{n})
    if document.content_type == PHOTOS_CONTENT_TYPE:
        raise _not_found(doc_id)
    data = await blobs.store().load(db, doc_id)
    if data is None:
        raise _not_found(doc_id)
    return document, data


async def get_document_photo(db: Database, user_id: str, doc_id: str, page_no: int) -> bytes:
    """照片文档的第几页照片 (从 1 数). 权限和查看文本一样."""
    document = await _readable_document(db, user_id, doc_id)
    data = await photo_service.photo(db, document.id, page_no) if document.content_type == PHOTOS_CONTENT_TYPE else None
    if data is None:
        raise _not_found(doc_id)
    return data


async def get_document_chunks(db: Database, user_id: str, doc_id: str) -> list[ParentChunkSpan]:
    """每个块在原文里的位置 (调试, 以后的引用溯源用; 前端目前不展示). 还没处理完的文档返回空列表."""
    await _readable_document(db, user_id, doc_id)
    return await chunk_repo.list_spans(db, doc_id)


async def retry_document(db: Database, owner_id: str, doc_id: str) -> Document:
    """把失败的文档重新入队. 只有 failed 状态能重试, 其他状态 409.

    顺序是刻意的: 先把文档改成 pending, 再把任务放回队列.
    反过来的话, 任务一入队 worker 就可能领走, 先写 processing 甚至 ready,
    之后的 "改成 pending" 会把它盖掉, 文档就永远停在 pending.
    先改文档用条件更新 (只有 failed 才改), 并发点两次重试只有一次成功.
    worker 总是先把任务标成 failed, 再把文档标成 failed (worker._give_up),
    所以文档是 failed 时, 任务一定已经是 failed, 下面的 requeue 一定成功.
    """
    document = await _owned_document(db, owner_id, doc_id)
    if not await doc_repo.set_status(db, doc_id, "pending", only_if="failed"):
        raise DocumentNotRetryableError(
            f"document is {document.status}, only failed documents can be retried",
            details={"status": document.status},
        )
    await job_repo.requeue_failed(db, INDEX_JOB, doc_id)
    return await _owned_document(db, owner_id, doc_id)


async def delete_document(db: Database, owner_id: str, doc_id: str) -> None:
    """软删除. 几个集合 + 一个计数, 没有事务, 所以想清楚 "中途崩了会留下什么":
      ① 元数据   先删它: 从这一刻起用户就看不到这个文档了, 也能重新上传同一个文件
      ② 原始文件 崩在这之前: blob 留着, 没人能引用到, 到期也不会被 TTL 清掉 - 只浪费空间
      ③ 任务     崩在这之前: worker 可能还会处理一次已删除的文档, 结果写到看不见的记录上, 无害
      ④ 切块     硬删 (派生数据, 见 documents/index/repositories/chunks.py). 崩在这之前: 块留着
      ⑤ 计数 -1  崩在这之前: 知识库卡片上的数字多 1, 不影响任何功能
    正在处理中的文档也能删: worker 领任务时会跳过已删除的任务 (jobs.claim).
    但一个**已经在跑**的索引任务, 可能在 ④ 之后才把块写进去. 所以 ④ 只是尽力清理,
    "检索不到已删除文档的块" 最终要由 Day 6 的检索来保证: 只在活着的文档里搜.
    """
    document = await _owned_document(db, owner_id, doc_id)
    if not await doc_repo.soft_delete(db, owner_id, doc_id):
        return  # 并发删除: 另一个请求已经删掉了, 结果一样
    await blobs.store().soft_delete(db, [doc_id])
    await job_repo.soft_delete_by_docs(db, [doc_id])
    await delete_index_data(db, [doc_id])
    # 学习的轮次和作答记录: 由学习模块在「文档删了」的通知里删 (core/cleanup.py, 登记在 app/main.py)
    await cleanup.documents_deleted(db, [doc_id])
    await knowledge_bases.increment_document_count(db, document.kb_id, -1)
