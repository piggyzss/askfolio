"""文档的领域服务：上传 / 列表 / 详情 / 重试。

为什么 Day 2 开始多出一层 services/？
  Day 1 的「创建知识库」只有一步写入，路由直接调 repository 就够了。
  上传要协调四件事：校验知识库归属 → 存原始字节 → 写元数据 + 计数 → 入队索引任务。
  这些编排逻辑放路由里，路由就不只做 HTTP 了；放某个 repository 里，它就得认识别的集合。
  所以：repository 只管一个集合怎么存取，service 负责把几个 repository 编排成一个业务动作。
"""

import hashlib
from datetime import UTC, datetime
from pathlib import PurePath

from bson import ObjectId
from pymongo.errors import DuplicateKeyError

from app.db import Database, MongoDoc
from app.errors import (
    ConflictError,
    FileTooLargeError,
    NotFoundError,
    UnsupportedFileTypeError,
)
from app.models import Document
from app.repositories import documents as doc_repo
from app.repositories import jobs as job_repo
from app.repositories import knowledge_bases as kb_repo

INDEX_JOB = "index_document"

# 按扩展名决定类型，**不信任**客户端传的 Content-Type —— 那是请求方随便填的
# PDF或其他更多类型 在 Day 5 接入解析器时再加进来
ALLOWED_TYPES = {".md": "text/markdown", ".txt": "text/plain"}


async def _require_kb(db: Database, owner_id: str, kb_id: str) -> None:
    if await kb_repo.get(db, owner_id, kb_id) is None:
        raise NotFoundError(f"knowledge base {kb_id} not found")

# 核心逻辑：上传
async def upload(
    db: Database,
    owner_id: str,
    kb_id: str,
    filename: str,
    data: bytes,
    *,
    max_bytes: int,
) -> tuple[Document, bool]:
    """上传一个文档。返回 (文档, 是否新建)。

    幂等：同一个文件（按内容 hash）重复上传到同一个知识库，返回已有的那条，不新建。

    写入顺序是刻意的 —— Mongo 单机没有跨集合事务，所以要想清楚「中途崩了会留下什么」：
      ① blob    崩在这之后：留下一个没人引用的 blob，浪费点空间，无害
      ② 元数据  崩在这之后：文档卡在 pending、没有任务 —— 用户再传一次同一个文件，
                走「已存在」分支，会重新入队，自愈
      ③ 计数 +1
      ④ 入队
    反过来先写元数据后写 blob，崩溃就会留下一个「指向不存在内容」的文档，任务必然失败。
    """
    # ----------- step1: 知识库存不存在，是不是属于该user ----------- 
    await _require_kb(db, owner_id, kb_id)

    # ----------- step2: 文件名、类型、大小校验 ----------- 
    name = PurePath(filename).name.strip()[:255]  # 去掉客户端可能带上的路径
    content_type = ALLOWED_TYPES.get(PurePath(name).suffix.lower())
    if not name or content_type is None:
        raise UnsupportedFileTypeError(f"only {', '.join(ALLOWED_TYPES)} files are supported")
    if len(data) > max_bytes:
        raise FileTooLargeError(f"file exceeds {max_bytes} bytes")

    # ----------- step3: 幂等，同一个文件不重复入库 ----------- 
    # 幂等的意思是：同一个操作做一次和做多次，结果一样
    # 这里的做法是用文件内容算出一个 sha256 指纹（文件名不同但内容相同，也算同一个文件）
    sha256 = hashlib.sha256(data).hexdigest()

    # 先查一次是**优化**（大多数重复上传在这里就返回了，不用写 blob）。
    # 真正的**保证**是下面 insert 撞唯一索引 —— 两个并发请求可能同时查到「不存在」。
    existing = await doc_repo.find_by_hash(db, owner_id, kb_id, sha256)
    if existing is not None:
        # enqueue 本身也是幂等的：任务不存在就插入，已存在就什么都不改
        # 所以重复调用 enqueue 是安全的，不会产生两个任务，也不会把正在执行的任务重置成排队状态
        await job_repo.enqueue(db, INDEX_JOB, existing.id, owner_id)
        # 如果同一个知识库里已经有这个指纹，就直接返回已有的文档，第二个返回值 False 表示「不是新建的」
        return existing, False

    # ----------- step4: 写入数据库：按固定顺序写四个集合（blob、元数据、计数、入队索引任务） ----------- 
    # 在插入前自己生成的：这样 blob 和文档可以用同一个 _id，两者靠这个 id 关联起来。
    doc_id = ObjectId()
    now = datetime.now(UTC)
    # 4-1：写文件字节（blob）
    await doc_repo.save_blob(db, doc_id, owner_id, data)
    record: MongoDoc = {
        "_id": doc_id,
        "kb_id": kb_id,
        "owner_id": owner_id,
        "filename": name,
        "content_type": content_type,
        "size_bytes": len(data),
        "sha256": sha256,
        "status": "pending",
        "error": None,
        "char_count": None,
        "created_at": now,
        "updated_at": now,
    }
    try:
        # 4-2：写文档元数据
        document = await doc_repo.insert(db, record)
    except DuplicateKeyError:
        # 并发上传了同一个文件，另一个请求先插进去了。清掉自己的 blob，返回对方那条。
        await doc_repo.delete_blob(db, doc_id)
        winner = await doc_repo.find_by_hash(db, owner_id, kb_id, sha256)
        assert winner is not None
        return winner, False

    # 4-3：知识库文档数+1
    await kb_repo.increment_document_count(db, kb_id)
    # 4-4：入队索引任务 
    await job_repo.enqueue(db, INDEX_JOB, document.id, owner_id)

    # 为什么顺序这么讲究？因为当前的 MongoDB 单机部署没有跨集合事务：
    # 这四次写入不是「要么全成功、要么全不做」，中途进程崩溃，前面写进去的数据就留在那里了
    # 所以要逐个推演「崩在每一步之后，会留下什么」：
    # ① 写完blob ：留下一个没人引用的 blob，浪费点空间，无害
    # ② 元数据   ：文档卡在 pending、没有任务 —— 用户再传一次同一个文件 --> 走「已存在」分支，那里会补一次 enqueue，能自愈
    # ③ 计数 +1 ： 计数对了，但没有任务 —— 同上，再传一次就能自愈
    # ④ 入队
    # 反过来先写元数据后写 blob，崩溃就会留下一个「指向不存在内容」的文档，任务必然失败

    # 此时返回的文档都是 status=pending。用户拿到的只是「已收到」，不是「已处理完」
    # 真正的处理在后台 worker 里（生命周期的 ⑩ 到 ⑬），那是 worker.py 和 indexing.py 的事
    return document, True


# 列出某个知识库的文档
async def list_documents(db: Database, owner_id: str, kb_id: str) -> list[Document]:
    # 先确认知识库存在且属于你：否则「别人的知识库」会返回一个空列表，
    # 看起来无害，但等于承认了这个 id 存在 - 统一 404
    await _require_kb(db, owner_id, kb_id)
    return await doc_repo.list_by_kb(db, owner_id, kb_id)


# 查单个文档，前端靠它轮询状态
async def get_document(db: Database, owner_id: str, doc_id: str) -> Document:
    document = await doc_repo.get(db, owner_id, doc_id)
    if document is None:
        raise NotFoundError(f"document {doc_id} not found")
    return document


# 失败的文档重新入队
async def retry_document(db: Database, owner_id: str, doc_id: str) -> Document:
    """把失败的文档重新入队。只有 failed 状态能重试，其他状态 409"""
    document = await get_document(db, owner_id, doc_id)
    if document.status != "failed" or not await job_repo.requeue_failed(db, doc_id):
        raise ConflictError(f"document is {document.status}, only failed documents can be retried")
    await doc_repo.set_status(db, doc_id, "pending")
    return await get_document(db, owner_id, doc_id)
