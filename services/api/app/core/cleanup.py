"""删除时的连带清理: 被删的一方只发通知, 不知道谁要跟着清理; 谁要清理, 由接线层 (app/main.py) 登记.

为什么这样做 (docs/ideas/engineering/backend-modules.md 第四节):
删知识库要连带删文档, 学习记录, 问答历史; 删文档要连带删学习记录. 如果知识库模块直接调用这些模块,
而文档模块平时又要用知识库模块的权限检查, 两个模块就互相引用了.
改成通知以后, 依赖只剩一个方向: 各模块 → core.

    knowledge_base_deleting(db, kb_id)   知识库删除之前: 各模块删掉这个知识库里自己的数据
    documents_deleted(db, doc_ids)       文档删除之后: 各模块删掉和这些文档有关的数据

每个处理函数都要能重复执行 (崩在中途时用户会再点一次删除), 和原来的要求一样.
"""

from collections.abc import Awaitable, Callable

from app.core.db import Database

KbHandler = Callable[[Database, str], Awaitable[None]]
DocsHandler = Callable[[Database, list[str]], Awaitable[None]]

_kb_deleting: list[KbHandler] = []
_documents_deleted: list[DocsHandler] = []


def on_knowledge_base_deleting(*handlers: KbHandler) -> None:
    for h in handlers:
        if h not in _kb_deleting:
            _kb_deleting.append(h)


def on_documents_deleted(*handlers: DocsHandler) -> None:
    for h in handlers:
        if h not in _documents_deleted:
            _documents_deleted.append(h)


async def knowledge_base_deleting(db: Database, kb_id: str) -> None:
    for h in _kb_deleting:
        await h(db, kb_id)


async def documents_deleted(db: Database, doc_ids: list[str]) -> None:
    if doc_ids:
        for h in _documents_deleted:
            await h(db, doc_ids)
