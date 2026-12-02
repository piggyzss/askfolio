"""顶栏搜索 (2026-12-02 作者定的第一版, docs/ideas/platform/global-search.md): **只按名字和标题找, 不搜正文**.

  知识库   自己的 + 添加着的公共知识库, 名字里有这个词 (不分大小写)
  文档     这些知识库里的文档, 文件名里有这个词; 正文不在搜索范围 (正文用「提问」来查)
只在这个人能用的知识库里找 (自己的 + 添加着的公共库), 别人的知识库永远搜不到.
"""

from app.core.db import Database
from app.modules.documents import api as documents
from app.modules.knowledge_bases import api as kb_api
from app.modules.search.schemas import DocumentHit, LibraryHit, SearchResults

MAX_LIBRARIES = 5
MAX_DOCUMENTS = 8


async def search(db: Database, user_id: str, query: str) -> SearchResults:
    q = query.strip().lower()
    if not q:
        return SearchResults(libraries=[], documents=[])
    own = await kb_api.list_owned(db, user_id)
    added = [kb for kb in [await kb_api.get_catalog(db, i) for i in await kb_api.added_ids(db, user_id)] if kb]
    usable = [(kb, False) for kb in own] + [(kb, True) for kb in added]
    names = {kb.id: kb.name for kb, _ in usable}

    libraries = [LibraryHit(id=kb.id, name=kb.name, public=public) for kb, public in usable if q in kb.name.lower()]
    docs = await documents.search_titles(db, list(names), query, MAX_DOCUMENTS)
    return SearchResults(
        libraries=libraries[:MAX_LIBRARIES],
        documents=[DocumentHit(id=d.id, kb_id=d.kb_id, kb_name=names[d.kb_id], filename=d.filename) for d in docs],
    )
