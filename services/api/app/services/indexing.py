"""索引任务的处理函数 (handler): 链路 A 的 "解析 → 切分 → 存储".

    原始字节 ──parse──▶ 规范文本 (存进 document_texts)
            ──split──▶ 父块[] / 子块[] ──存储──▶ parent_chunks / child_chunks
                                                    ──embed──▶ 子块的向量 (child_chunks.embedding)
                                                                    + 文档 ready (附统计)

每一步具体怎么做在 app/rag/ (纯函数), app/llm/embeddings.py 和 repositories/chunks.py 里,
这里只负责按顺序串起来.

先存块, 再算向量: 算向量要调外部接口, 可能失败 (限流, 超时). 失败时任务按退避重试,
重试会重新切一遍 (结果一样, 按键覆盖) 再算一遍向量 -
不会留下 "一半有向量一半没有" 还标成 ready 的文档.
没配 embedding 的 key 时跳过这一步: 文档照常 ready, 只是检索不到它.

handler 必须**幂等**: 同样的输入跑两遍, 结果和跑一遍一样.
因为任务队列只能保证 "至少执行一次" (at-least-once) - worker 在写完结果,
还没来得及标记任务成功时崩了, 这个任务就会被别的 worker 再跑一遍.
"至少一次投递 + 幂等处理" = 效果上的恰好一次. 这是所有任务系统的标准答案.
这里的幂等由两处保证: 块按自然键覆盖写 (见 chunks.replace_for_document), 统计是覆盖写而不是累加.

处理函数只负责算, **不写文档的 ready 状态**: 它返回统计, 由 worker 在 "确认这次领取还有效"
(带围栏的 mark_succeeded) 之后再写 ready. 否则一个租约已经过期的 worker 也能把文档改成 ready.
"""

import asyncio

from app.config import get_settings
from app.db import Database
from app.errors import PermanentJobError, UnreadableContentError
from app.llm import embeddings
from app.models import IndexStats
from app.rag.headers import headings, path_at, with_header
from app.rag.parser import parse
from app.rag.splitter import split
from app.repositories import chunks as chunk_repo
from app.repositories import documents as doc_repo
from app.repositories import jobs as job_repo
from app.repositories import texts as text_repo
from app.repositories.jobs import EMBED_JOB, Job


async def index_document(db: Database, job: Job) -> IndexStats:
    # 文档在排队期间可能被删掉了: 没必要再切, 也不能给已删除的文档写块
    document = await doc_repo.get(db, job.doc_id)
    if document is None:
        raise PermanentJobError("Document was deleted")
    data = await doc_repo.load_blob(db, job.doc_id)
    if data is None:
        raise PermanentJobError("Original file is missing")

    # 解析失败 (编码不对, 文件损坏, 扫描版 PDF) 重试也不会好: 转成永久错误, 不浪费重试次数.
    # 解析 PDF / DOCX 是吃 CPU 的同步代码: 放到线程里, 别卡住事件循环 (API 请求和 worker 共用它)
    try:
        parsed = await asyncio.to_thread(parse, data, document.content_type)
    except UnreadableContentError as e:
        raise PermanentJobError(e.message) from e
    text = parsed.text
    # 先存规范文本, 再切块: 块的字符区间指的就是这份文本里的位置, 查看页显示的也是它
    await text_repo.save(db, document.id, parsed)

    s = get_settings()
    parents = split(
        text,
        parent_max_tokens=s.chunk_parent_max_tokens,
        child_max_tokens=s.chunk_child_max_tokens,
    )
    if not parents:
        raise PermanentJobError("File contains no text")

    await chunk_repo.replace_for_document(db, document, parents)

    # 子块按 seq 顺序排好 (和 splitter 的编号一致), 第 i 个向量写给 seq = i 的子块
    embedder = embeddings.get_embedder()
    if embedder is not None:
        children = [c for p in parents for c in p.children]
        texts = [c.text for c in children]
        if s.chunk_context_headers:
            # 只改算向量用的文字, 存进库里的块不变 (见 rag/headers.py)
            marks = headings(text)
            texts = [
                with_header(document.filename, path_at(marks, c.char_start), c.text)
                for c in children
            ]
        # patient: 后台任务不着急, 被限流就等一等接着算 (见 embeddings.py)
        vectors = await embedder.embed(texts, patient=True)
        await chunk_repo.set_embeddings(db, document.id, vectors)

    # 写完再确认一次文档还在: 用户可能在我们切块, 算向量的这段时间里删掉了它.
    # 删除是 "先标记文档已删除, 再删块" (services/documents.delete_document), 所以:
    #   我们的块写在删块之前 → 被删除那一步删掉
    #   写在删块之后         → 这里一定能看到文档已删除, 自己删掉
    # 两种交错都不会留下孤儿块 ("先写, 再检查" 不能反过来, 先检查再写会漏掉中间的删除)
    if await doc_repo.get(db, job.doc_id) is None:
        await chunk_repo.delete_by_docs(db, [job.doc_id])
        await text_repo.delete_by_docs(db, [job.doc_id])
        raise PermanentJobError("Document was deleted")

    return IndexStats(
        chars=len(text),
        parents=len(parents),
        chunks=sum(len(p.children) for p in parents),
    )


async def backfill_embeddings(db: Database) -> int:
    """给检索上线 (Day 6) 之前就处理好的文档补上向量. 返回排了几个任务.

    这是一次性的数据迁移, 由 scripts/backfill_embeddings.py 手动运行, 不放在每次启动里:
    它要扫一遍所有子块, 放在启动路径上会拖慢每一次部署.

    哪些要补: 子块还没有向量, 文档还在而且是 ready 的.
    每个文档入队一次 (幂等入队, 跑多少次都一样); 上次补失败了的 (比如被限流) 重新排队.
    真正的计算由后台 worker 慢慢做; 补的过程中文档保持 ready (见 worker.BACKGROUND_KINDS).
    没配 embedding 的 key 时什么都不做.
    """
    if embeddings.get_embedder() is None:
        return 0
    queued = 0
    for doc_id in await chunk_repo.docs_missing_embeddings(db):
        document = await doc_repo.get(db, doc_id)
        if document is not None and document.status == "ready":
            await job_repo.enqueue(db, EMBED_JOB, doc_id, document.owner_id)
            await job_repo.requeue_failed(db, EMBED_JOB, doc_id)
            queued += 1
    return queued
