"""文档的 HTTP 路由层。

和 knowledge_bases 路由一样只做三件事：收参数、调 service、定状态码和响应模型。
领域异常（NotFoundError 等）不在这里 try/except —— main.py 里的异常处理器统一翻译。
"""

from typing import Annotated

from fastapi import APIRouter, File, Response, UploadFile, status

from app.config import get_settings
from app.deps import CurrentUserId, Db
from app.models import Document, DocumentContent, Page, error_response_doc
from app.services import documents as service

# 每个接口都可能返回的错误，在 router 上统一声明一次
router = APIRouter(
    tags=["documents"],
    responses={
        404: error_response_doc("不存在，或你没有权限"),
    },
)


@router.post(
    "/knowledge-bases/{kb_id}/documents",
    response_model=Document,
    status_code=status.HTTP_201_CREATED,
    responses={
        200: {"model": Document, "description": "同一文件已上传过，返回已有文档"},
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
) -> Document:
    """上传一个文档，立刻返回，索引在后台异步进行。

    这就是链路 A「慢、可以异步」的体现：请求只负责把文件安全地存下来并入队，
    用户拿到 status=pending 的文档，之后轮询 GET /documents/{id} 看进度。
    如果在请求里同步做解析和嵌入，一个大文件就能让请求超时。

    file.read(max + 1)：只多读 1 个字节就足以判断「超了」，
    不会因为有人传了一个 2GB 的文件就把 2GB 读进内存。
    """
    max_bytes = get_settings().max_upload_bytes
    data = await file.read(max_bytes + 1)
    document, created = await service.upload(
        db, owner_id, kb_id, file.filename or "", data, max_bytes=max_bytes
    )
    if not created:
        response.status_code = status.HTTP_200_OK
    return document


@router.get("/knowledge-bases/{kb_id}/documents", response_model=Page[Document])
async def list_documents(kb_id: str, db: Db, owner_id: CurrentUserId) -> Page[Document]:
    return Page.of(await service.list_documents(db, owner_id, kb_id))


@router.get("/documents/{doc_id}", response_model=Document)
async def get_document(doc_id: str, db: Db, owner_id: CurrentUserId) -> Document:
    return await service.get_document(db, owner_id, doc_id)


@router.get(
    "/documents/{doc_id}/content",
    response_model=DocumentContent,
    responses={
        422: error_response_doc("文件不是 UTF-8 文本（DOCUMENT_UNREADABLE）")
    },
)
async def get_document_content(doc_id: str, db: Db, user_id: CurrentUserId) -> DocumentContent:
    """文档的文本内容（查看页）。权限和文档列表一样：主人，或公开知识库的登录用户。

    只返回文本，不提供原始文件下载。超过 20 万字符只返回前面部分（truncated=true）。
    """
    return await service.get_document_content(db, user_id, doc_id)


@router.post(
    "/documents/{doc_id}/retry",
    response_model=Document,
    status_code=status.HTTP_202_ACCEPTED,
    responses={409: error_response_doc("只有 failed 状态的文档能重试")},
)
async def retry_document(doc_id: str, db: Db, owner_id: CurrentUserId) -> Document:
    """202 Accepted：请求已接受，但工作还没做完 —— 正好描述「重新入队」。"""
    return await service.retry_document(db, owner_id, doc_id)


@router.delete("/documents/{doc_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_document(doc_id: str, db: Db, owner_id: CurrentUserId) -> Response:
    """删除文档（软删除）。只有主人能删；删除后同一个文件可以重新上传。"""
    await service.delete_document(db, owner_id, doc_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
