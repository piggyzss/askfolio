"""一份文档的「索引数据」: 切块, 规范文本, 章节, 建议问题. 都是从原文算出来的派生数据, 随时可以重建.

三个地方要把它们一起删掉, 以前各写一遍 (2026-11-23 合成这一个函数):
  删除文档 (documents/services/documents.py 的 delete_document)
  删除知识库 (documents/api.py 的 delete_for_kb, 收到「知识库要删了」的通知时调用)
  索引写完发现文档已经被删了 (index/services/indexing.py: 清掉自己刚写进去的)
学习数据 (练习的轮次, 作答记录) 不在这里: 它们不是从原文算出来的, 属于 learn 模块, 由删除通知交给它自己删 (core/cleanup.py).
"""

from app.core.db import Database
from app.modules.documents.index.repositories import chunks as chunk_repo
from app.modules.documents.index.repositories import sections as section_repo
from app.modules.documents.index.repositories import suggestions as suggestion_repo
from app.modules.documents.index.repositories import texts as text_repo


async def delete_index_data(db: Database, doc_ids: list[str]) -> None:
    await chunk_repo.delete_by_docs(db, doc_ids)
    await text_repo.delete_by_docs(db, doc_ids)
    await section_repo.delete_by_docs(db, doc_ids)
    await suggestion_repo.delete_by_docs(db, doc_ids)
