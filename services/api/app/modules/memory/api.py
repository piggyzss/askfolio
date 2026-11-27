"""记忆模块对外公开的函数: 取放进提示词的记忆 (问答、自适应辅导用), 后台整理, 删除通知,
以及整理要读的动静从哪来 (use_activity: 接线层登记提问和作答, memory 不 import ask / learn)."""

from app.core.db import Database
from app.modules.memory import repository as _repo
from app.modules.memory.service import (
    Activity,
    consolidate,
    for_prompt,
    use_activity,
)

__all__ = [
    "Activity",
    "consolidate",
    "delete_for_kb",
    "for_prompt",
    "use_activity",
]


async def delete_for_kb(db: Database, kb_id: str) -> None:
    """知识库要删了: 只和它有关的记忆一起删 (全局的留着)."""
    await _repo.delete_for_kb(db, kb_id)
