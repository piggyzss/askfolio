"""顶栏搜索的结果 (docs/ideas/platform/global-search.md)."""

from pydantic import BaseModel


class LibraryHit(BaseModel):
    id: str
    name: str
    public: bool  # 添加了的公共知识库 (界面上带一个小标)


class DocumentHit(BaseModel):
    id: str
    kb_id: str
    kb_name: str
    filename: str


class SearchResults(BaseModel):
    """说明文档 (/docs 的页面) 不在这里: 它们是网站自己的文件, 网页那边自己搜, 和这里的结果合在一起显示."""

    libraries: list[LibraryHit]
    documents: list[DocumentHit]
