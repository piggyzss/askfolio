"""问答历史: 列出主人在一个知识库里问过的问题和回答 (写入在 ask.py 回答结束时)."""

from app.core.db import Database
from app.modules.ask import repository as history_repo
from app.modules.ask.schemas import AskHistoryItem
from app.modules.documents import api as documents
from app.modules.knowledge_bases.api import require_usable


async def list_history(
    db: Database, owner_id: str, kb_id: str, *, before: str | None, limit: int
) -> tuple[list[AskHistoryItem], int]:
    """问答历史: 只看自己问过的 (按提问的人存). 公共知识库里每个人的历史各管各的.

    引用的文档后来被删了的, 来源标成 deleted: 前端显示成灰色, 点不开.
    """
    await require_usable(db, owner_id, kb_id)
    items, total = await history_repo.list_page(db, owner_id, kb_id, before=before, limit=limit)
    cited = list({src.doc_id for item in items for src in item.sources})
    alive = await documents.filenames(db, cited)
    for item in items:
        item.sources = [
            src.model_copy(update={"deleted": src.doc_id not in alive}) for src in item.sources
        ]
    return items, total
