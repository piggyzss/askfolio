"""数据模型。

三层拆分（和 Day1 的 taskapi 练习是同一套思路）：
  KnowledgeBaseCreate —— 客户端能传什么
  KnowledgeBase       —— 服务端存什么、返回什么
把它们合成一个类，客户端就能伪造 id / owner_id / created_at。
"""

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field

from app.errors import ErrorCode

# 它是一个 Pydantic 模型，FastAPI 一看到这种类型，就知道要从请求体 JSON 里解析
# 校验不通过就自动返回 422，函数根本不会被调用
# 对应Express中step2: 自己读请求体，自己校验
# 可见性：用枚举而不是 is_public 布尔值。以后要加「拿到链接才能看」（unlisted）
# 或「分享给指定的人」，只是多一个枚举值，不用改字段、不用迁移数据。
#   private —— 只有主人能看到
#   public  —— 所有**登录用户**都能看到（只读），并出现在首页的「公开知识库」列表里
Visibility = Literal["private", "public"]


class KnowledgeBaseCreate(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    description: str = Field(default="", max_length=500)
    # 默认私有：公开是一个需要用户主动做出的决定，不能是默认值
    visibility: Visibility = "private"


class KnowledgeBaseUpdate(BaseModel):
    """PATCH 的请求体：只传要改的字段，没传的保持原样。

    三个字段都是可选的 —— 和 KnowledgeBaseCreate 分开定义，
    否则「name 必填」和「PATCH 只改 visibility」就矛盾了。
    """

    name: str | None = Field(default=None, min_length=1, max_length=80)
    description: str | None = Field(default=None, max_length=500)
    visibility: Visibility | None = None


class KnowledgeBase(BaseModel):
    id: str
    owner_id: str
    name: str
    description: str
    visibility: Visibility
    document_count: int = 0
    created_at: datetime


# 文档的状态是给**用户**看的：上传了没、能不能问了、失败了为什么。
# 任务（Job）的状态是给**系统**看的：排队、被谁领走、试了几次。
# 两套状态故意分开 —— 用户不需要知道「第 2 次重试正在退避」，只需要知道「处理中」。
DocumentStatus = Literal["pending", "processing", "ready", "failed"]


class Document(BaseModel):
    """文档的元数据。

    注意这里**没有**文件内容。原始字节存在 document_blobs 集合里（引用，不是嵌入），
    理由见 repositories/documents.py 顶部的注释。
    """

    id: str
    kb_id: str
    owner_id: str
    filename: str
    content_type: str
    size_bytes: int
    status: DocumentStatus
    error: str | None = None
    char_count: int | None = None
    created_at: datetime
    updated_at: datetime


class DocumentContent(BaseModel):
    """文档的文本内容（查看页用）。

    只返回解码后的文本，不提供原始文件下载。很大的文件只返回前 max_chars 个字符，
    truncated 告诉前端「后面还有」—— 页面渲染几 MB 的文本会卡，而查看通常只需要看个大概。
    """

    id: str
    filename: str
    content_type: str
    text: str
    total_chars: int
    truncated: bool


class Page[T](BaseModel):
    items: list[T]
    total: int

    @classmethod
    def of(cls, items: list[T]) -> "Page[T]":
        """不分页的列表：total 就是条数。以后真分页时 total 是总条数，和 items 长度不同。"""
        return cls(items=items, total=len(items))


class ErrorBody(BaseModel):
    """一个错误。流式问答中途出错时，error 事件的 data 也是这个形状。

    code      给程序判断（前后端的契约，见 errors.py 的编号规则）
    message   给开发者和日志看，前端不直接展示
    retryable 前端据此决定要不要显示「重试」
    details   给前端拼文案用的结构化参数，比如 {"max_bytes": 4194304}
    """

    code: ErrorCode
    message: str
    retryable: bool
    details: dict[str, Any] = Field(default_factory=dict)


class ErrorResponse(BaseModel):
    """所有错误响应的响应体：{"error": {...}}，包括 422 校验失败和 500。

    在路由的 responses= 里声明它，错误响应才会出现在 OpenAPI 里 ——
    不声明的话，前端生成的类型里根本看不到「这个接口会返回 404」。
    """

    error: ErrorBody


def error_response_doc(description: str) -> dict[str, Any]:
    """OpenAPI 里一条错误响应的声明，用在 responses= 里。

    不写成 {"model": ErrorResponse}：那样 FastAPI 会套用路由的 response_class，
    流式问答接口的错误就会被登记成 text/event-stream，生成的前端类型就错了。所以手写 content。
    """
    return {
        "description": description,
        "content": {
            "application/json": {"schema": {"$ref": "#/components/schemas/ErrorResponse"}}
        },
    }
