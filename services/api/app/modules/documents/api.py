"""文档模块对外公开的函数. 别的模块只从这里取, 不直接用本模块的 repository (docs/ideas/engineering/backend-modules.md 第四节).

    检索            retrieve, Context        问答, 建议问题: 在块里找和问题最相关的原文
    文档            filenames, count_by_status, list_by_kb, search_titles (顶栏搜索: 只按文件名)
    章节, 原文      list_sections, make_section_id, split_section_id, get_text
                    section_texts / ready_sections / read_section_texts   (按节取文字: 出题、图谱、学习一轮)
    建议问题        list_suggestions
    删除通知        delete_for_kb   (挂在 core.cleanup 的「知识库要删了」上, 由 app/main.py 登记)
    注销账号        purge_blobs     (硬删原始文件; 经过 BlobStore, 以后换存储桶这里不用改)
    公共知识库建库  save_page, delete_document   (public_libraries 的建库 / 更新命令)
"""

from app.core.db import Database
from app.modules.documents.index.repositories.sections import list_for as list_sections
from app.modules.documents.index.repositories.sections import make_section_id, split_section_id
from app.modules.documents.index.repositories.texts import get as get_text
from app.modules.documents.index.services.cleanup import delete_index_data
from app.modules.documents.index.services.section_texts import (
    read_section_texts,
    ready_sections,
    section_texts,
)
from app.modules.documents.index.services.suggestions import list_for_kb as list_suggestions
from app.modules.documents.jobs import repository as _jobs
from app.modules.documents.repositories import blobs
from app.modules.documents.repositories import documents as _documents
from app.modules.documents.repositories.documents import (
    count_by_status,
    filenames,
    list_by_kb,
    search_titles,
)
from app.modules.documents.services.documents import delete_document
from app.modules.documents.services.retrieval import Context, retrieve
from app.modules.documents.services.web_import import save_page

__all__ = [
    "Context",
    "count_by_status",
    "delete_document",
    "delete_for_kb",
    "filenames",
    "get_text",
    "list_by_kb",
    "list_sections",
    "list_suggestions",
    "make_section_id",
    "purge_blobs",
    "read_section_texts",
    "save_page",
    "search_titles",
    "ready_sections",
    "retrieve",
    "section_texts",
    "split_section_id",
]


async def delete_for_kb(db: Database, kb_id: str) -> None:
    """知识库要删了: 软删它的文档, 原始文件, 索引任务; 硬删索引数据 (切块, 规范文本, 章节, 建议问题).
    每一步都能重复执行 (崩在中途时用户会再点一次删除)."""
    doc_ids = await _documents.soft_delete_by_kb(db, kb_id)
    await blobs.store().soft_delete(db, doc_ids)
    await _jobs.soft_delete_by_docs(db, doc_ids)
    await delete_index_data(db, doc_ids)


async def purge_blobs(db: Database, doc_ids: list[str]) -> None:
    """注销账号: 硬删这些文档的原始文件 (包括已经软删除、还在保留期里的)."""
    await blobs.store().purge(db, doc_ids)
