"""一份文档的「索引数据」: 切块, 规范文本, 章节, 建议问题. 都是从原文算出来的派生数据, 随时可以重建.

三个地方要把它们一起删掉, 以前各写一遍 (2026-11-23 合成这一个函数):
  删除文档 (services/documents.delete_document)
  删除知识库 (services/knowledge_bases.delete)
  索引写完发现文档已经被删了 (services/indexing: 清掉自己刚写进去的)
学习数据 (练习的轮次, 作答记录) 不在这里: 它们不是从原文算出来的, 由删除文档 / 删除知识库各自处理.
"""

from app.db import Database
from app.repositories import chunks as chunk_repo
from app.repositories import sections as section_repo
from app.repositories import suggestions as suggestion_repo
from app.repositories import texts as text_repo


async def delete_index_data(db: Database, doc_ids: list[str]) -> None:
    await chunk_repo.delete_by_docs(db, doc_ids)
    await text_repo.delete_by_docs(db, doc_ids)
    await section_repo.delete_by_docs(db, doc_ids)
    await suggestion_repo.delete_by_docs(db, doc_ids)
