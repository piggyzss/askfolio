"""工具层对外公开的: 全部工具的清单, 和建上下文 (先过权限检查).

问答的智能体和以后的 MCP 服务端都只从这里取工具 (docs/ideas/agent/agentic-rag.md 第四节).
"""

from app.core.db import Database
from app.modules.knowledge_bases.api import require_usable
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
    """调工具前先确认这个人能用这个知识库 (问答的智能体和 MCP 都走这一道): 自己的, 或者添加了的公共知识库
    (require_usable). owner_id 是在调的人; 建出来的 ToolContext 里换成内容的主人."""
    kb = await require_usable(db, owner_id, kb_id)
    # 公共知识库: 内容的主人是平台, 检索要按它查 (见 ToolContext)
    return ToolContext(db=db, owner_id=kb.owner_id, kb_id=kb_id)
