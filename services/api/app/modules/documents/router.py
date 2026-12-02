"""文档的 HTTP 路由层.

和 knowledge_bases 路由一样只做三件事: 收参数, 调 service, 定状态码和响应模型.
领域异常 (NotFoundError 等) 不在这里 try/except - main.py 里的异常处理器统一翻译.

两组路径, 各用一个 router ("浅嵌套", shallow nesting):
  kb_documents  /knowledge-bases/{kb_id}/documents   文档集合: 上传, 列表.
                集合属于哪个知识库, 这个关系必须出现在路径里
  documents     /documents/{doc_id}                  单个文档: 查看, 原文, 切分结果, 重试, 删除.
                文档 id 全局唯一, 不用再带知识库 id -
                带了反而要多查一次 "两者是否对得上", 漏了就是漏洞

为什么上传和列表放在这里, 而不是 knowledge_bases.py:
router 按 "操作和返回的是什么资源" 分, 不按 URL 前缀分. 这两个接口创建 / 返回的都是文档,
调的是 documents/services/documents.py; 知识库只是用来定位的父级.
"""

from typing import Annotated, Any
from urllib.parse import quote

from fastapi import APIRouter, File, Response, UploadFile, status
from pydantic import BaseModel, Field

from app.core.config import get_settings
from app.core.schemas import Page, Resp, error_response_doc, ok
from app.deps import CurrentUserId, Db
from app.modules.documents.photos import service as photos
from app.modules.documents.photos.service import ConfirmedPage, PhotoPage
from app.modules.documents.schemas import Document, DocumentContent, ImportQuotas, ParentChunkSpan
from app.modules.documents.services import documents as service
from app.modules.documents.services import quotas, web_import

# 每个接口都可能返回的错误, 在 router 上统一声明一次
_NOT_FOUND: dict[int | str, dict[str, Any]] = {404: error_response_doc("不存在，或你没有权限")}

kb_documents = APIRouter(
    prefix="/knowledge-bases/{kb_id}/documents", tags=["documents"], responses=_NOT_FOUND
)
documents = APIRouter(prefix="/documents/{doc_id}", tags=["documents"], responses=_NOT_FOUND)
# 拍照和网页导入今天还剩多少 (不属于某个知识库: 额度按人算)
import_quotas = APIRouter(prefix="/import-quotas", tags=["documents"])


@import_quotas.get("")
async def get_import_quotas(db: Db, user_id: CurrentUserId) -> Resp[ImportQuotas]:
    """今天识别了几页照片、导入了几个网页, 上限多少, 什么时候重置 (UTC 零点). 只读, 不扣额度."""
    return ok(await quotas.import_quotas(db, user_id))
# 首页卡片上的文件名 (不属于某个知识库: 一次给自己所有的知识库)
recent_files = APIRouter(prefix="/recent-files", tags=["documents"])


@recent_files.get("")
async def get_recent_files(db: Db, user_id: CurrentUserId) -> Resp[dict[str, list[str]]]:
    """自己每个知识库最新的几个文件名 (新的在前, 每个最多 10 个): {知识库 id: [文件名]}. 没有文档的知识库不出现."""
    return ok(await service.recent_files(db, user_id))


# 拍照上传: 一页一页识别 (草稿), 用户逐页确认后再拼成文档 (POST .../documents/photos)
kb_photo_pages = APIRouter(
    prefix="/knowledge-bases/{kb_id}/photo-pages", tags=["documents"], responses=_NOT_FOUND
)
_PHOTOS_OFF: dict[int | str, dict[str, Any]] = {
    503: error_response_doc("拍照上传没开，或者没配平台的 Gemini key（PHOTOS_UNAVAILABLE）")
}


# @kb_documents.post("") 加上前缀,
# 就变成总表里的一条 POST /knowledge-bases/{kb_id}/documents → upload_document.
# 前缀里的 {kb_id} 照样是路径参数, 函数参数里写 kb_id 就能拿到.
# 请求进来后, Starlette 按顺序在这张表里找第一条方法和路径都匹配的, 找到了就调用对应的函数, 一条都没有就返回 404
@kb_documents.post(
    "",
    status_code=status.HTTP_201_CREATED,
    responses={
        200: {"model": Resp[Document], "description": "同一文件已上传过，返回已有文档"},
        413: error_response_doc("文件超过大小上限"),
        415: error_response_doc("不支持的文件类型"),
    },
)
async def upload_document(
    kb_id: str,
    file: Annotated[UploadFile, File()],
    response: Response,
    db: Db,
    owner_id: CurrentUserId,
) -> Resp[Document]:
    """上传一个文档, 立刻返回, 索引在后台异步进行.

    这就是链路 A "慢, 可以异步" 的体现: 请求只负责把文件安全地存下来并入队,
    用户拿到 status=pending 的文档, 之后轮询 GET /documents/{id} 看进度.
    如果在请求里同步做解析和嵌入, 一个大文件就能让请求超时.

    file.read(max + 1): 只多读 1 个字节就足以判断 "超了",
    不会因为有人传了一个 2GB 的文件就把 2GB 读进内存.
    """
    max_bytes = get_settings().max_upload_bytes
    data = await file.read(max_bytes + 1)
    document, created = await service.upload(
        db, owner_id, kb_id, file.filename or "", data, max_bytes=max_bytes
    )
    if not created:
        response.status_code = status.HTTP_200_OK
    return ok(document)


class WebPageImport(BaseModel):
    url: str = Field(min_length=1, max_length=2000)


@kb_documents.post(
    "/web",
    status_code=status.HTTP_201_CREATED,
    responses={
        200: {"model": Resp[Document], "description": "同一个网页已经导入过，返回已有文档"},
        413: error_response_doc("网页正文超过大小上限"),
        422: error_response_doc("这个网页不能导入（WEB_PAGE_NOT_IMPORTABLE，details.reason 说明原因）"),
    },
)
async def import_web_page(kb_id: str, body: WebPageImport, response: Response, db: Db, owner_id: CurrentUserId) -> Resp[Document]:
    """从网页导入 (services/web_import.py): 抓取、抽正文, 存成一份 Markdown 文档, 和普通上传一样在后台索引."""
    document, created = await web_import.import_web_page(db, owner_id, kb_id, body.url)
    if not created:
        response.status_code = status.HTTP_200_OK
    return ok(document)


class PhotoDocumentCreate(BaseModel):
    """用户逐页确认完: 标题 + 按顺序的每一页 (草稿 id + 最后的文字, 用户可能改过)."""

    title: str
    pages: list[ConfirmedPage]


@kb_documents.post(
    "/photos",
    status_code=status.HTTP_201_CREATED,
    responses={
        200: {"model": Resp[Document], "description": "同一组照片已经确认过，返回已有文档"},
        422: error_response_doc("页数不对，或者每页都是空的"),
        **_PHOTOS_OFF,
    },
)
async def create_photo_document(
    kb_id: str, body: PhotoDocumentCreate, response: Response, db: Db, owner_id: CurrentUserId
) -> Resp[Document]:
    """把确认过的照片页拼成一份文档 (规范文本在这里就定下来, 不再重新识别), 和普通上传一样在后台索引."""
    document, created = await photos.create_document(db, owner_id, kb_id, body.title, body.pages)
    if not created:
        response.status_code = status.HTTP_200_OK
    return ok(document)


@kb_photo_pages.post(
    "",
    status_code=status.HTTP_201_CREATED,
    responses={
        413: error_response_doc("照片超过大小上限"),
        415: error_response_doc("不是 JPEG / PNG / WebP（PHOTO_UNSUPPORTED）"),
        422: error_response_doc("太糊（PHOTO_TOO_BLURRY），或者没认出文字（PHOTO_UNREADABLE）"),
        429: error_response_doc("今天识别的页数用完了（PHOTO_PAGES_EXHAUSTED）"),
        **_PHOTOS_OFF,
    },
)
async def add_photo_page(
    kb_id: str, file: Annotated[UploadFile, File()], db: Db, owner_id: CurrentUserId
) -> Resp[PhotoPage]:
    """识别一页照片, 存成草稿, 返回识别出的文字 (给用户逐页看、能改). 同步完成, 一页几秒.

    同一张照片再传一次 (网络重试) 返回已经识别好的那页, 不重复花钱.
    """
    max_bytes = get_settings().max_upload_bytes
    data = await file.read(max_bytes + 1)
    return ok(await photos.add_page(db, owner_id, kb_id, data, max_bytes=max_bytes))


@kb_documents.get("")
async def list_documents(kb_id: str, db: Db, owner_id: CurrentUserId) -> Resp[Page[Document]]:
    return ok(Page.of(await service.list_documents(db, owner_id, kb_id)))


@documents.get("")
async def get_document(doc_id: str, db: Db, owner_id: CurrentUserId) -> Resp[Document]:
    return ok(await service.get_document(db, owner_id, doc_id))


@documents.get(
    "/content",
    responses={422: error_response_doc("文件不是 UTF-8 文本（DOCUMENT_UNREADABLE）")},
)
async def get_document_content(
    doc_id: str, db: Db, user_id: CurrentUserId
) -> Resp[DocumentContent]:
    """文档的文本内容 (文档抽屉). 权限和文档列表一样: 主人, 或公开知识库的登录用户.

    只返回文本, 不提供原始文件下载. 超过 20 万字符只返回前面部分 (truncated=true).
    """
    return ok(await service.get_document_content(db, user_id, doc_id))


@documents.get(
    "/file",
    response_class=Response,
    responses={200: {"content": {"application/pdf": {}}, "description": "原始文件"}},
)
async def get_document_file(doc_id: str, db: Db, user_id: CurrentUserId) -> Response:
    """原始文件 (PDF, Word 的原件视图用), 不是 JSON 信封. 权限和查看文本一样.

    类型按我们的格式表定 (上传时按扩展名 + 文件头决定的), 不信任文件自称的类型;
    nosniff 不让浏览器自己猜类型 - 否则一个内容像 HTML 的文件可能被当成网页在我们的域名下执行.
    PDF 用 inline (浏览器自带的阅读器在页面里打开); 其他格式一律是附件 -
    Word 的原件视图是前端 fetch 下来自己渲染的, 不受这个头影响.
    """
    document, data = await service.get_document_file(db, user_id, doc_id)
    inline = document.content_type == "application/pdf"
    disposition = "inline" if inline else "attachment"
    return Response(
        content=data,
        media_type=document.content_type,
        headers={
            # 文件名可能有中文: 按 RFC 5987 编码
            "Content-Disposition": f"{disposition}; filename*=UTF-8''{quote(document.filename)}",
            "X-Content-Type-Options": "nosniff",
            # 只给登录的人看, 浏览器可以缓存, 中间的 CDN 不能缓存
            "Cache-Control": "private, max-age=300",
        },
    )


@documents.get(
    "/photos/{page_no}",
    response_class=Response,
    responses={200: {"content": {"image/jpeg": {}}, "description": "照片文档的第几页照片（从 1 数）"}},
)
async def get_document_photo(doc_id: str, page_no: int, db: Db, user_id: CurrentUserId) -> Response:
    """照片文档的原件: 一页一张 JPEG (查看原文时对照). 权限和查看文本一样."""
    data = await service.get_document_photo(db, user_id, doc_id, page_no)
    return Response(
        content=data,
        media_type="image/jpeg",
        headers={"X-Content-Type-Options": "nosniff", "Cache-Control": "private, max-age=3600"},
    )


@documents.get("/chunks")
async def get_document_chunks(
    doc_id: str, db: Db, user_id: CurrentUserId
) -> Resp[Page[ParentChunkSpan]]:
    """文档切出来的块: 父块按顺序排, 子块挂在各自的父块下.

    只有位置, 不带文字 (文字从 /content 取).
    """
    return ok(Page.of(await service.get_document_chunks(db, user_id, doc_id)))


@documents.post(
    "/retry",
    status_code=status.HTTP_202_ACCEPTED,
    responses={409: error_response_doc("只有 failed 状态的文档能重试")},
)
async def retry_document(doc_id: str, db: Db, owner_id: CurrentUserId) -> Resp[Document]:
    """202 Accepted: 请求已接受, 但工作还没做完 - 正好描述 "重新入队"."""
    return ok(await service.retry_document(db, owner_id, doc_id))


@documents.delete("", status_code=status.HTTP_204_NO_CONTENT)
async def delete_document(doc_id: str, db: Db, owner_id: CurrentUserId) -> Response:
    """删除文档 (软删除). 只有主人能删; 删除后同一个文件可以重新上传."""
    await service.delete_document(db, owner_id, doc_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
