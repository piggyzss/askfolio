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


# 公共知识库的分类标签: 固定词表, 平台建库时从这里选, 用户不能加 (2026-12-01 定, docs/ideas/rag/web-docs-source.md「标签」)
CatalogTag = Literal[
    "frontend", "backend", "python", "javascript", "database", "ai", "devops", "mobile", "language",
    "writing", "product", "english", "knowledge",
]  # fmt: skip
CATALOG_TAGS: tuple[str, ...] = CatalogTag.__args__  # type: ignore[attr-defined]


class CatalogInfo(BaseModel):
    """公共知识库 (平台按许可证收录的开源文档) 才有的信息. 用户自己的知识库没有这一项.

    公共知识库就是一个普通的知识库: 主人是平台 (config.public_library_owner), visibility = public,
    文档、索引、图谱只存一份; 用户「添加」到自己的列表后能提问、练习 (见 library_members).
    """

    source_url: str  # 文档站 / 仓库目录的地址 (页面上「来源」, 能点回去)
    version: str  # 文档的版本 (15.1): 大版本各是一个库, 小版本在原库里更新
    license: str  # 文档的许可证 (SPDX 名字: MIT、Apache-2.0、CC-BY-4.0…), 只收允许转载和改编的
    license_url: str  # 许可证的证据: 许可证文件 / 页面的地址
    checked_at: datetime  # 最近一次查许可证、更新内容的时间 (页面上「更新于」)
    tags: list[CatalogTag] = []
    # 署名: 每家要求的写法不同 (Google 要求「Portions of this page are modifications based on work created and shared
    # by Google…」, MIT 要保留版权声明, PSF 要说明改了什么…), 建库时照对方的要求写好, 库页面和练习的地方原样显示
    attribution: str = ""
    # 相同方式共享 (CC BY-SA): 从这份内容改出来的题、讲解也要按同一个许可证提供并署名 (2026-12-01 作者同意).
    # 建库时按许可证自动判断; 界面上在提问、练习的地方多一行说明
    share_alike: bool = False
    # 有了新的大版本以后旧库冻结: 不再更新, 照常能用; newer_id 指向新版 (页面顶部「有新版本」)
    frozen: bool = False
    newer_id: str | None = None


class KnowledgeBase(BaseModel):
    id: str
    owner_id: str
    name: str
    description: str
    visibility: Visibility
    purpose: Purpose | None = None
    document_count: int = 0
    created_at: datetime
    catalog: CatalogInfo | None = None  # 公共知识库才有

    def purpose_for(self, user_id: str) -> Purpose | None:
        """学习目标 (备考、面试…) 是主人给自己的库定的: 别人 (公共库、公开库的使用者) 用时不带."""
        return self.purpose if self.owner_id == user_id else None
