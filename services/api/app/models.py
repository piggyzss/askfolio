"""数据模型。

三层拆分（和 Day1 的 taskapi 练习是同一套思路）：
  KnowledgeBaseCreate —— 客户端能传什么
  KnowledgeBase       —— 服务端存什么、返回什么
把它们合成一个类，客户端就能伪造 id / owner_id / created_at。
"""

from datetime import datetime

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


class Page[T](BaseModel):
    items: list[T]
    total: int
