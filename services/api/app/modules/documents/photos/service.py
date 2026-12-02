"""拍照上传的编排 (docs/ideas/rag/photo-upload.md): 一页一页识别 → 用户逐页确认 → 拼成一份文档放进知识库.

    手机 ──一页照片──▶ add_page: 预处理 (转正, 缩小, 量清晰度) → 太糊就拒 → 识别 → 存成草稿 → 返回文字
         ──(逐页看、能改)──▶ create_document: 用户确认过的文字拼成规范文本 (记下每页起点) → 文档 + 入队索引

和普通上传最大的不同: 规范文本**不是**索引任务从原件解析出来的, 而是在这里 (用户确认时) 就定下来、存好的.
索引任务看到照片文档就直接用存好的文字 (index/services/indexing.py), 永远不重新识别:
重新识别一次, 结果可能和用户确认过的不一样, 引用的高亮就错位了, 还要再花一次钱.
"""

import hashlib
import json
from dataclasses import replace
from datetime import UTC, datetime

from pydantic import BaseModel

from app.core.config import get_settings
from app.core.days import utc_day
from app.core.db import Database, MongoDoc
from app.core.errors import (
    FileTooLargeError,
    PhotoPageNotFoundError,
    PhotoPagesExhaustedError,
    PhotosUnavailableError,
    PhotoTooBlurryError,
    UnreadableContentError,
    quota_details,
)
from app.llm import vision
from app.modules.documents.index.repositories import texts as text_repo
from app.modules.documents.jobs import repository as job_repo
from app.modules.documents.jobs.repository import INDEX_JOB
from app.modules.documents.photos import images
from app.modules.documents.photos import repository as photo_repo
from app.modules.documents.repositories import blobs
from app.modules.documents.repositories import documents as doc_repo
from app.modules.documents.schemas import Document
from app.modules.documents.services import storage
from app.modules.knowledge_bases import api as kb_api
from app.modules.settings import api as llm_access
from app.rag.parser import Parsed

# 照片文档的类型: 不是一个能下载的原文件, 原件是几张照片 (photo_pages). 前端按它显示「照片」图块
PHOTOS_CONTENT_TYPE = "application/vnd.askfolio.photos"
# 两页之间空一行: 每页各自是一段 Markdown, 不会粘成一段
PAGE_SEPARATOR = "\n\n"


class PhotoPage(BaseModel):
    """识别好的一页 (草稿): 手机拿到后给用户看、能改."""

    id: str
    text: str
    width: int
    height: int
    sharpness: float


class ConfirmedPage(BaseModel):
    """用户确认过的一页: 草稿 id + 最后的文字 (用户可能改过)."""

    id: str
    text: str


def _require_enabled() -> vision.Transcriber:
    s = get_settings()
    transcriber = vision.get_transcriber()
    if not s.photos_enabled or transcriber is None:
        raise PhotosUnavailableError("photo upload is not available")
    return transcriber


async def _check_daily_limit(db: Database, owner_id: str) -> None:
    limit = get_settings().photo_pages_per_day
    _, today, resets_at = utc_day(datetime.now(UTC))
    used = await photo_repo.count_since(db, owner_id, today)
    if used >= limit:
        raise PhotoPagesExhaustedError(
            "daily photo page limit reached",
            details=quota_details("photo_pages", limit=limit, used=used, resets_at=resets_at),
        )


async def _pay_for_page(db: Database, owner_id: str) -> llm_access.StarCharge | None:
    """识别一页之前: 开着星星时花 1 颗 (不够报 PHOTO_PAGES_EXHAUSTED, details.quota.kind = stars); 关着时查每天的页数."""
    if not get_settings().stars_on:
        await _check_daily_limit(db, owner_id)
        return None
    now = datetime.now(UTC)
    needed = llm_access.star_cost("photo")
    charge = await llm_access.spend_stars(db, owner_id, needed, now)
    if charge is None:
        raise PhotoPagesExhaustedError(
            "not enough stars to read a photo",
            details=await llm_access.stars_exhausted_details(db, owner_id, needed, now),
        )
    return charge


async def add_page(db: Database, owner_id: str, kb_id: str, data: bytes, *, max_bytes: int) -> PhotoPage:
    """识别一页照片, 存成草稿. 同一张照片再传一次 (网络重试) 直接返回已经识别好的, 不再花钱."""
    transcriber = _require_enabled()
    await kb_api.require_owned(db, owner_id, kb_id)
    if len(data) > max_bytes:
        raise FileTooLargeError(
            f"photo exceeds {max_bytes} bytes",
            details=quota_details("file_size", limit=max_bytes, used=len(data), max_bytes=max_bytes),
        )
    # 存满了就别识别了 (识别要花钱, 最后也成不了文档); create_document 里还会再查一次
    await storage.require_room(db, owner_id)

    prepared = images.prepare(data)
    sha256 = hashlib.sha256(prepared.jpeg).hexdigest()
    existing = await photo_repo.find_draft_by_hash(db, owner_id, kb_id, sha256)
    if existing is not None:
        return _to_page(existing)

    s = get_settings()
    if prepared.sharpness < s.photo_min_sharpness:
        raise PhotoTooBlurryError(
            "photo is too blurry to read",
            details={"sharpness": prepared.sharpness, "min_sharpness": s.photo_min_sharpness},
        )
    charge = await _pay_for_page(db, owner_id)
    try:
        transcript = await transcriber.transcribe(prepared.jpeg, "image/jpeg")
    except BaseException:
        # 没拿到识别结果 (服务商出错、超时): 这一页不算钱. 拿到了但内容不能用的 (下面 check) 照样扣
        if charge is not None:
            await llm_access.refund_stars(db, charge, datetime.now(UTC))
        raise
    # 先记账再判断能不能用: 输出不可信的那一次, 钱也花了
    await llm_access.platform_usage(db, owner_id, kb_id)(replace(transcript.completion, step="photo"))
    text = vision.check(transcript.raw, transcript.finish_reason)

    row = await photo_repo.insert_draft(
        db,
        owner_id=owner_id,
        kb_id=kb_id,
        sha256=sha256,
        data=prepared.jpeg,
        width=prepared.width,
        height=prepared.height,
        sharpness=prepared.sharpness,
        text=text,
        model=transcript.completion.model,
        draft_hours=s.photo_draft_hours,
    )
    return _to_page(row)


def _to_page(row: MongoDoc) -> PhotoPage:
    return PhotoPage(
        id=str(row["_id"]),
        text=row["text"],
        width=row["width"],
        height=row["height"],
        sharpness=row["sharpness"],
    )


def join_pages(texts: list[str]) -> Parsed:
    """确认过的每页文字 → 规范文本 + 每页起点 (引用能指到「第几张照片」). 纯函数."""
    starts: list[int] = []
    parts: list[str] = []
    offset = 0
    for i, text in enumerate(texts):
        if i:
            parts.append(PAGE_SEPARATOR)
            offset += len(PAGE_SEPARATOR)
        starts.append(offset)
        parts.append(text)
        offset += len(text)
    return Parsed("".join(parts), "markdown", starts)


async def create_document(
    db: Database, owner_id: str, kb_id: str, title: str, pages: list[ConfirmedPage]
) -> tuple[Document, bool]:
    """用户逐页确认完: 拼成一份文档放进知识库, 入队索引. 返回 (文档, 是否新建).

    写入顺序 (没有跨集合事务, 想清楚崩在每一步之后会怎样):
      ① 原件清单 (blob: 这几页的 id)   崩了: 留一个没人引用的小 blob, 无害
      ② 规范文本                       崩了: 留一条没人引用的文本, 无害 (按文档 id 覆盖写)
      ③ 文档元数据                     崩了: 文档 pending 没任务; 照片还是草稿, 到期清掉. 再确认一次走「已存在」分支自愈
      ④ 照片挂到文档上 ⑤ 计数 ⑥ 入队
    规范文本必须在入队之前存好: 索引任务只读它, 不重新识别.
    """
    _require_enabled()
    await kb_api.require_owned(db, owner_id, kb_id)
    s = get_settings()
    if not 1 <= len(pages) <= s.photo_max_pages:
        raise UnreadableContentError(
            f"a photo document has 1 to {s.photo_max_pages} pages",
            details={"max_pages": s.photo_max_pages},
        )
    ids = [p.id for p in pages]
    if len(set(ids)) != len(ids):
        raise UnreadableContentError("the same page is listed twice")
    rows = {str(r["_id"]): r for r in await photo_repo.drafts(db, owner_id, kb_id, ids)}
    missing = [i for i in ids if i not in rows]
    if missing:
        raise PhotoPageNotFoundError("photo page not found or already used", details={"missing": missing})

    texts = [p.text.strip() for p in pages]
    if not any(texts):
        raise UnreadableContentError("all pages are empty")
    parsed = join_pages(texts)
    name = (title.strip() or "Photos")[:120]
    # 同一组照片 + 同样的文字再确认一次 = 同一份文档 (和普通上传一样按内容去重)
    manifest = json.dumps({"pages": [rows[i]["sha256"] for i in ids], "text": parsed.text}).encode()
    sha256 = hashlib.sha256(manifest).hexdigest()
    existing = await doc_repo.find_by_hash(db, owner_id, kb_id, sha256)
    if existing is not None:
        await job_repo.enqueue(db, INDEX_JOB, existing.id, owner_id)
        return existing, False
    # 和普通上传同一个存储上限 (services/storage.py)
    await storage.require_room(db, owner_id)

    doc_id = doc_repo.new_id()
    await blobs.store().save(db, doc_id, owner_id, manifest)
    await text_repo.save(db, doc_id, parsed)
    document = await doc_repo.insert(
        db,
        doc_id,
        kb_id=kb_id,
        owner_id=owner_id,
        filename=name,
        content_type=PHOTOS_CONTENT_TYPE,
        size_bytes=len(parsed.text.encode()),
        sha256=sha256,
    )
    await photo_repo.attach(db, doc_id, ids)
    await kb_api.increment_document_count(db, kb_id)
    await job_repo.enqueue(db, INDEX_JOB, document.id, owner_id)
    return document, True


async def photo(db: Database, doc_id: str, page_no: int) -> bytes | None:
    """照片文档的第几页照片 (查看原文时对照). 调用方先检查过文档可读."""
    return await photo_repo.load_page(db, doc_id, page_no)
