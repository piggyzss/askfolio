"""公共知识库的接口数据."""

from pydantic import BaseModel, model_validator

from app.modules.knowledge_bases.schemas import CatalogInfo


class PublicLibrary(BaseModel):
    """目录里的一项. added: 当前用户添加着没有."""

    id: str
    name: str
    description: str
    document_count: int
    catalog: CatalogInfo
    added: bool


class PublicLibraryList(BaseModel):
    """目录页: 公共库 (已添加的排前面) + 固定的标签词表 + 已添加几个 / 最多几个."""

    items: list[PublicLibrary]
    tags: list[str]
    added: int
    limit: int


class FetchPlan(BaseModel):
    """怎么抓这个公共库. 建库时定好, 存在库上 (knowledge_bases 的 fetch_plan), 接口里不返回:
    以后更新再跑一次 import 用同一套, 不会因为参数记错把页删掉. 三种找页的办法, 只能选一种:

      都不填        从 source_url 自动找 (llms.txt → GitHub 目录 → sitemap → 顺着链接)
      index_pages   只取这几页上列出的链接, 限定在 prefix 下面 (VOA: 几个系列的列表页)
      urls          精选清单: 就收这几页 (维基百科专题: 自动挑会漏掉核心条目, 人挑一份清单)
    exclude_text: 正文里出现这些 (正则, 不分大小写) 的页不收 (VOA: 根据 AP / Reuters / AFP 稿件改编的).
    """

    index_pages: list[str] = []
    prefix: str = ""
    urls: list[str] = []
    exclude_text: list[str] = []

    @model_validator(mode="after")
    def _one_way(self) -> "FetchPlan":
        if self.index_pages and self.urls:
            raise ValueError("give index_pages or urls, not both")
        if self.prefix and not self.index_pages:
            raise ValueError("prefix only applies with index_pages")
        return self
