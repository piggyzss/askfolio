"""工具层的基本形状: 一个工具 = 名字 + 什么时候用 + 参数格式 + 执行.

工具本身不知道是谁在调它: 问答的智能体 (modules/ask/agent/) 通过模型的原生工具调用用它,
以后的 MCP 服务端 (app/mcp/) 让 Claude Code / Cursor 用它 (docs/ideas/agent/agentic-rag.md 第四节).
所以这里不引用 LangGraph, 也不引用任何模型 SDK; 参数格式 (JSON Schema) 由 Pydantic 模型生成, 名字和说明只写一处.
"""

from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field
from typing import Any

from pydantic import BaseModel, ValidationError

from app.core.db import Database


@dataclass(frozen=True)
class ToolContext:
    """能查哪个知识库. 由 open_context (api.py) 先过权限检查再建, 工具里不再查权限.

    owner_id 是**内容的主人**, 不一定是在调的人: 公共知识库的内容归平台 (检索的块按 kb_id + owner_id 过滤).
    """

    db: Database
    owner_id: str
    kb_id: str


@dataclass(frozen=True)
class Evidence:
    """工具找到的一段原文, 带出处: 问答把它编号成回答里的 [n], 点了回到原文高亮.

    char_start / char_end 是规范文本里的区间 (和检索的段落、章节同一套坐标).
    """

    doc_id: str
    filename: str
    char_start: int
    char_end: int
    text: str
    where: str = ""  # 给人看的位置, 比如章节标题 (可以为空)


@dataclass(frozen=True)
class ToolOutput:
    """一次工具调用的结果.

    text      给模型看的文字 (不含原文: 原文在 evidence 里, 由调用方编号后拼进去)
    evidence  找到的原文 (search, read_section 有; list_documents, get_outline 没有)
    summary   给用户看的一句 (「查找过程」里每一步后面那句, 比如「4 段, 来自 2 份文档」)
    """

    text: str
    evidence: list[Evidence] = field(default_factory=list)
    summary: str = ""


class ToolError(Exception):
    """参数不对、文档不在这个知识库里这类: 告诉模型哪里不对, 让它换个调用, 不中断整个问答."""


@dataclass(frozen=True)
class ToolSpec:
    """一个工具的全部定义.

    description 是给模型看的, 要写清「什么时候该用」; label 是「查找过程」里给人看的动作名
    (由调用方按参数拼出来, 比如「搜索「退款状态」」).
    """

    name: str
    description: str
    args: type[BaseModel]
    run: Callable[[ToolContext, Any], Awaitable[ToolOutput]]

    def parameters(self) -> dict[str, Any]:
        schema = self.args.model_json_schema()
        schema.pop("title", None)
        return schema

    async def call(self, ctx: ToolContext, raw_args: dict[str, Any]) -> ToolOutput:
        """校验参数再执行. 参数不对 → ToolError (调用方把错误原样告诉模型)."""
        try:
            args = self.args.model_validate(raw_args)
        except ValidationError as e:
            problems = "; ".join(f"{'.'.join(map(str, x['loc']))}: {x['msg']}" for x in e.errors())
            raise ToolError(f"invalid arguments for {self.name}: {problems}") from e
        return await self.run(ctx, args)
