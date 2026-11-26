"""知识库模块对外公开的函数: 权限检查, 文档数的增减 (文档模块上传 / 删除时调用),
以及列出一个人自己的知识库 (MCP 的 list_knowledge_bases 用)."""

from app.modules.knowledge_bases.repository import increment_document_count
from app.modules.knowledge_bases.service import (
    KbCheck,
    list_owned,
    require_owned,
    require_readable,
)

__all__ = [
    "KbCheck",
    "increment_document_count",
    "list_owned",
    "require_owned",
    "require_readable",
]
