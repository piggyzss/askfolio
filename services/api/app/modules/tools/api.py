"""工具层对外公开的: 全部工具的清单, 和建上下文 (先过权限检查).

问答的智能体和以后的 MCP 服务端都只从这里取工具 (docs/ideas/agent/agentic-rag.md 第四节).
"""

from app.core.db import Database
from app.modules.knowledge_bases.api import require_owned
from app.modules.tools.base import Evidence, ToolContext, ToolError, ToolOutput, ToolSpec
from app.modules.tools.documents import GET_OUTLINE, LIST_DOCUMENTS, READ_SECTION, SEARCH
from app.modules.tools.knowledge_graph import CONCEPT_RELATIONS, LIST_TOPICS

REGISTRY: dict[str, ToolSpec] = {
    t.name: t
    for t in (SEARCH, LIST_DOCUMENTS, GET_OUTLINE, READ_SECTION, LIST_TOPICS, CONCEPT_RELATIONS)
}

__all__ = [
    "REGISTRY",
    "Evidence",
    "ToolContext",
    "ToolError",
    "ToolOutput",
    "ToolSpec",
    "open_context",
]


async def open_context(db: Database, owner_id: str, kb_id: str) -> ToolContext:
    """调工具前先确认这个人能查这个知识库. 问答只给主人 (和提问一样: 提问花的是主人的钱),
    所以这里用 require_owned; 以后 MCP 也走这一道."""
    await require_owned(db, owner_id, kb_id)
    return ToolContext(db=db, owner_id=owner_id, kb_id=kb_id)
