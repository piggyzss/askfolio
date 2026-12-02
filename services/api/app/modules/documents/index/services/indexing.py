"""索引任务的处理函数 (handler): 链路 A 的 "解析 → 切分 → 存储".

    原始字节 ──parse──▶ 规范文本 (存进 document_texts)
            ──split──▶ 父块[] / 子块[] ──存储──▶ parent_chunks / child_chunks
                                                    ──embed──▶ 子块的向量 (child_chunks.embedding)
            ──sections──▶ 5-12 节 (document_sections, 学习按节出题)     + 文档 ready (附统计)

每一步具体怎么做在 app/rag/ (纯函数), app/llm/embeddings.py 和 documents/index/repositories/chunks.py 里,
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

from datetime import UTC, datetime

from app.core.config import get_settings
from app.core.db import Database
from app.core.errors import ErrorCode, PermanentJobError, UnreadableContentError, quota_details
from app.core.logs import LogEvent, log_event
from app.llm import embeddings, get_light_llm, moderation
from app.modules.documents.index.repositories import chunks as chunk_repo
from app.modules.documents.index.repositories import sections as section_repo
from app.modules.documents.index.repositories import suggestions as suggestion_repo
from app.modules.documents.index.repositories import texts as text_repo
from app.modules.documents.index.services import suggestions
from app.modules.documents.index.services.cleanup import delete_index_data
from app.modules.documents.index.services.sectioning import split_document
from app.modules.documents.jobs.repository import Job
from app.modules.documents.photos import repository as photo_repo
from app.modules.documents.photos.service import PHOTOS_CONTENT_TYPE
from app.modules.documents.repositories import blobs
from app.modules.documents.repositories import documents as doc_repo
from app.modules.documents.schemas import Document, IndexStats
from app.modules.settings import api as llm_access
from app.rag.headers import headings, path_at, with_header
from app.rag.parser import parse_isolated
from app.rag.splitter import split


async def index_document(db: Database, job: Job) -> IndexStats:
    # 文档在排队期间可能被删掉了: 没必要再切, 也不能给已删除的文档写块
    document = await doc_repo.get(db, job.doc_id)
    if document is None:
        raise PermanentJobError("Document was deleted")
    data = await blobs.store().load(db, job.doc_id)
    if data is None:
        raise PermanentJobError("Original file is missing")

    if document.content_type == PHOTOS_CONTENT_TYPE:
        # 拍照上传的文档: 规范文本是用户逐页确认时就存好的 (documents/photos/service.py), 直接用.
        # 不重新识别照片: 结果可能和用户确认过的不一样 (引用会错位), 还要再花一次钱
        stored = await text_repo.get(db, document.id)
        if stored is None:
            raise PermanentJobError("Photo document text is missing")
        parsed = stored
    else:
        # 解析失败 (编码不对, 文件损坏, 扫描版 PDF, 解析超时) 重试也不会好:
        # 转成永久错误, 不浪费重试次数.
        # 解析 PDF / DOCX 是吃 CPU 的同步代码: 放到线程里, 别卡住事件循环 (API 请求和 worker 共用它)
        try:
            parsed = await parse_isolated(
                data, document.content_type, timeout=get_settings().parse_timeout_seconds
            )
        except UnreadableContentError as e:
            raise PermanentJobError(e.message) from e
        # 文字太多: 索引要很久 (每个子块都要算向量), 检索也慢. 重试也不会变少, 直接永久失败, 说清楚怎么办
        limit = get_settings().max_document_chars
        if len(parsed.text) > limit:
            raise PermanentJobError(
                f"Too much text ({len(parsed.text):,} characters, the limit is {limit:,}). "
                "Split the file into smaller parts and upload them separately.",
                user_code=ErrorCode.DOCUMENT_TOO_LONG,
                details=quota_details("document_chars", limit=limit, used=len(parsed.text)),
            )
        # 先存规范文本, 再切块: 块的字符区间指的就是这份文本里的位置, 查看页显示的也是它
        await text_repo.save(db, document.id, parsed)
    text = parsed.text

    # 审核 (只拦违法内容): 在切块、算向量之前, 违法的东西一个块都不进库
    await _moderate(db, document, text)

    s = get_settings()
    parents = split(
        text,
        parent_max_tokens=s.chunk_parent_max_tokens,
        child_max_tokens=s.chunk_child_max_tokens,
        heading_break=s.chunk_heading_break,
    )
    if not parents:
        raise PermanentJobError("File contains no text")

    await chunk_repo.replace_for_document(db, document, parents)

    # 子块按 seq 顺序排好 (和 splitter 的编号一致), 第 i 个向量写给 seq = i 的子块
    embedder = embeddings.get_embedder()
    if embedder is not None:
        # 先遍历父块，再遍历每个父块的子块，把所有子块摊平成一个列表
        children = [c for p in parents for c in p.children]
        texts = [c.text for c in children]
        # rag.md 中提到的上下文标签（Contextual Chunk Headers），默认关
        if s.chunk_context_headers:
            # 只改算向量用的文字, 存进库里的块不变 (见 rag/headers.py)
            marks = headings(text)
            texts = [
                with_header(document.filename, path_at(marks, c.char_start), c.text)
                for c in children
            ]
        # patient: 后台任务不着急, 被限流就等一等接着算 (见 embeddings.py)
        vectors = await embedder.embed(texts, patient=True)
        await chunk_repo.set_embeddings(db, document.id, vectors, s.embedding_model)

    # 切节 (学习按节出题). 有标题的不调模型; 没标题的用平台的模型分, 模型用不了就均匀分 -
    # 切节本身不会让索引失败
    await index_sections(db, document, text)

    # 写完再确认一次文档还在: 用户可能在我们切块, 算向量的这段时间里删掉了它.
    # 删除是 "先标记文档已删除, 再删块" (documents/services/documents.py 的 delete_document), 所以:
    #   我们的块写在删块之前 → 被删除那一步删掉
    #   写在删块之后         → 这里一定能看到文档已删除, 自己删掉
    # 两种交错都不会留下孤儿块 ("先写, 再检查" 不能反过来, 先检查再写会漏掉中间的删除)
    if await doc_repo.get(db, job.doc_id) is None:
        await delete_index_data(db, [job.doc_id])
        raise PermanentJobError("Document was deleted")

    return IndexStats(
        chars=len(text),
        parents=len(parents),
        chunks=sum(len(p.children) for p in parents),
    )


async def _moderate(db: Database, document: Document, text: str) -> None:
    """入库审核 (app/llm/moderation.py): 只拦违法内容 (涉及未成年人的性内容).

    拦下时: 删掉原文件、规范文本和照片, 文档标成失败 (PermanentJobError, 不重试), 记一条 ERROR 让作者看一眼.
    审核接口暂时不可用: 异常往上抛, 任务按退避重试 —— 不会因为没审成就放进库.
    """
    moderator = moderation.get_moderator()
    if moderator is None:
        return
    verdict = await moderator.check_texts([text])
    if not verdict.illegal and document.content_type == PHOTOS_CONTENT_TYPE:
        # 拍照的原图也要看: 照片里可能没有字
        images = []
        for page_no in range(1, get_settings().photo_max_pages + 1):
            image = await photo_repo.load_page(db, document.id, page_no)
            if image is None:
                break
            images.append(image)
        verdict = await moderator.check_images(images)
    if not verdict.illegal:
        return
    await blobs.store().delete(db, document.id)
    await text_repo.delete_by_docs(db, [document.id])
    await photo_repo.soft_delete_by_docs(db, [document.id])
    log_event(LogEvent.CONTENT_REJECTED, doc=document.id, owner=document.owner_id, kb=document.kb_id, category=verdict.category)
    raise PermanentJobError("This file can't be added: it contains content that isn't allowed.")


async def index_sections(db: Database, document: Document, text: str) -> None:
    """给一份文档切节, 出建议问题, 都存下来 (索引的最后一步, 文档变成 Ready 之前).

    没有标题的文档切节要调一次平台的模型; 建议问题每份文档调一次 (都只看骨架, 很便宜),
    用量记在文档主人名下. 建议问题要用检索验证, 所以放在嵌入之后.
    """

    record = llm_access.platform_usage(db, document.owner_id, document.kb_id)

    title = next((h.title for h in headings(text) if h.level == 1), document.filename)
    gateway = get_light_llm()  # 只看骨架的简单活: 用便宜一档的模型 (没配就是平台的模型)
    spans, method = await split_document(text, title, gateway, record)
    await section_repo.replace_for_document(db, document, spans, method)

    # 建议问题 (Ask 里没提问时显示): 用切好的节做骨架让模型出题, 再用检索验证. 失败也不影响文档
    questions = await suggestions.generate(
        db,
        doc_id=document.id,
        kb_id=document.kb_id,
        owner_id=document.owner_id,
        text=text,
        spans=spans,
        gateway=gateway,
        on_usage=record,
    )
    await suggestion_repo.replace_for_document(
        db, document.id, document.kb_id, questions, datetime.now(UTC)
    )
