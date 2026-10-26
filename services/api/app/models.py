"""数据模型。

三层拆分（和 Day1 的 taskapi 练习是同一套思路）：
  KnowledgeBaseCreate —— 客户端能传什么
  KnowledgeBase       —— 服务端存什么、返回什么
把它们合成一个类，客户端就能伪造 id / owner_id / created_at。
"""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

# 它是一个 Pydantic 模型，FastAPI 一看到这种类型，就知道要从请求体 JSON 里解析
# 校验不通过就自动返回 422，函数根本不会被调用
# 对应Express中step2: 自己读请求体，自己校验
class KnowledgeBaseCreate(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    description: str = Field(default="", max_length=500)


class KnowledgeBase(BaseModel):
    id: str
    owner_id: str
    name: str
    description: str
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


class Page[T](BaseModel):
    items: list[T]
    total: int


class ErrorResponse(BaseModel):
    """所有 4xx 错误的响应体：{"detail": "..."}。

    和 FastAPI 自带的 HTTPException 格式一致，main.py 里领域异常的翻译也用这个形状。
    在路由的 responses= 里声明它，错误码才会出现在 OpenAPI 里 ——
    不声明的话，前端生成的类型里根本看不到「这个接口会返回 404」。
    """

    detail: str
