"""数据模型.

三层拆分 (和 Day1 的 taskapi 练习是同一套思路):
  KnowledgeBaseCreate - 客户端能传什么
  KnowledgeBase       - 服务端存什么, 返回什么
把它们合成一个类, 客户端就能伪造 id / owner_id / created_at.
"""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

from app.modules.learner_profile.schemas import Purpose

# 它是一个 Pydantic 模型, FastAPI 一看到这种类型, 就知道要从请求体 JSON 里解析
# 校验不通过就自动返回 422, 函数根本不会被调用
# 对应Express中step2: 自己读请求体, 自己校验
# 可见性: 用枚举而不是 is_public 布尔值. 以后要加 "拿到链接才能看" (unlisted)
# 或 "分享给指定的人", 只是多一个枚举值, 不用改字段, 不用迁移数据.
#   private - 只有主人能看到
#   public  - 所有**登录用户**都能看到 (只读), 并出现在首页的 "公开知识库" 列表里
Visibility = Literal["private", "public"]


class KnowledgeBaseCreate(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    description: str = Field(default="", max_length=500)
    # 默认私有: 公开是一个需要用户主动做出的决定, 不能是默认值
    visibility: Visibility = "private"
    # 用来做什么 (备考 / 面试 / 学新知识 / 工作查资料): 问答、出题、报告按它调整讲法.
    # 客户端默认填「关于你」里的第一项; 没传 = 跟着「关于你」走
    purpose: Purpose | None = None


class KnowledgeBaseUpdate(BaseModel):
    """PATCH 的请求体: 只传要改的字段, 没传的保持原样.

    三个字段都是可选的 - 和 KnowledgeBaseCreate 分开定义,
    否则 "name 必填" 和 "PATCH 只改 visibility" 就矛盾了.
    """

    name: str | None = Field(default=None, min_length=1, max_length=80)
    description: str | None = Field(default=None, max_length=500)
    visibility: Visibility | None = None
    purpose: Purpose | None = None


class KnowledgeBaseShare(BaseModel):
    """分享链接 (只给主人看). token 为空 = 没在分享; readers = 通过链接加入的人数."""

    token: str | None
    readers: int


class KnowledgeBase(BaseModel):
    id: str
    owner_id: str
    name: str
    description: str
    visibility: Visibility
    purpose: Purpose | None = None
    document_count: int = 0
    created_at: datetime
