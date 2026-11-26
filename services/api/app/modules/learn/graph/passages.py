"""取要考的原文 (PassageSource 的真实现): 按章节取.

一段原文 = 一节 (document_sections, 索引时切好的, 见 app/modules/documents/index/services/sectioning.py):
  section_id     "文档 id:节的序号"
  section_title  节的标题
  text           规范文本里这一节的那一段 (超过 MAX_CHARS 只取开头)
  section_state  这个人这一节的掌握程度 (从作答记录算, app/modules/learn/graph/progress.py); 自动选题型看它

文档在变成 Ready 之前就切好了节 (app/modules/documents/index/services/indexing.py), 所以能练的文档一定有节.

范围:
  section   就这一节
  document  这份文档的各节
  mixed / question   整个知识库的各节 (question = 从 Ask 带来的一问, 以后改成按这个问题检索相关的节)
最多取 MAX_PASSAGES 段, 均匀地从头到尾挑 (不只考开头).
"""

from collections.abc import Collection
from dataclasses import dataclass
from typing import Any, cast

from app.core.db import Database
from app.core.errors import NothingToLearnError
from app.modules.documents import api as documents
from app.modules.learn.graph.progress import Answer, SectionState, section_state
from app.modules.learn.graph.state import Passage, Scope
from app.modules.learn.repositories import answers as learn_answers
from app.modules.learn.repositories import rounds as learn_rounds

MAX_PASSAGES = 10
MAX_CHARS = 4000


def spread(items: list[Any], n: int) -> list[Any]:
    """从 items 里均匀挑 n 个 (保持顺序). 不用随机数: 同样的输入挑出同样的段, 好测试, 好复现."""
    if len(items) <= n:
        return items
    step = len(items) / n
    return [items[int(i * step)] for i in range(n)]


@dataclass(frozen=True)
class SectionInfo:
    doc_id: str
    section_id: str
    title: str


@dataclass
class _Candidate:
    """候选的一节. 先只带位置 (挑中了才去读文字)."""

    doc_id: str
    section_id: str
    title: str
    span: tuple[int, int]
    text: str = ""


class DocumentPassages:
    """owner_id: 谁在练 (算每一节的掌握程度用); 不传就都当作 new."""

    def __init__(self, db: Database, owner_id: str | None = None) -> None:
        self._db = db
        self._owner_id = owner_id

    async def states(
        self, kb_id: str, unfinished: Collection[str] | None = None
    ) -> dict[str, SectionState]:
        """这个人在这个知识库里每一节的软状态 (没答过的节不在里面 = new).
        unfinished: 还没做完的轮次的 id; 调用方已经查过就传进来, 不传就在这里查"""
        if self._owner_id is None:
            return {}
        by_section: dict[str, list[Answer]] = {}
        for row in await learn_answers.for_kb(self._db, self._owner_id, kb_id):
            by_section.setdefault(str(row["section_id"]), []).append(cast(Answer, row))
        # 还没做完的轮次: 最近一轮是它的节算 "learning"
        if unfinished is None:
            cards = await learn_rounds.unfinished(self._db, self._owner_id, kb_id)
            unfinished = {str(c["_id"]) for c in cards}
        return {sid: section_state(rows, unfinished) for sid, rows in by_section.items()}

    async def sections(self, kb_id: str) -> list["SectionInfo"]:
        """整个知识库的节 (Learn 首页, 文档页的目录): 标题, 属于哪份文档. 不读文字."""
        candidates = await self._candidates(kb_id, None, "")
        return [
            SectionInfo(
                doc_id=c.doc_id,
                section_id=c.section_id,
                title=c.title,
            )
            for c in candidates
        ]

    async def section_title(self, kb_id: str, section_id: str) -> str | None:
        """一节的标题 (章节抽屉). 不存在, 或者文档已经删了: None."""
        doc_id, part = documents.split_section_id(section_id)
        if not doc_id or not part:
            return None
        found = await self._candidates(kb_id, doc_id, part)
        if not found or not await documents.filenames(self._db, [doc_id]):
            return None
        return found[0].title

    async def passages_for(self, scope: Scope) -> list[Passage]:
        kb_id, level = scope["kb_id"], scope["level"]
        doc_id: str | None = None
        part = ""
        if level == "document":
            doc_id = scope.get("document_id")
        elif level == "section":
            doc_id, part = documents.split_section_id(scope.get("section_id") or "")
            if not part:  # "文档 id:" 或者只有文档 id: 不能悄悄变成整份文档
                raise NothingToLearnError(f"bad section id {scope.get('section_id')!r}")
        if level in ("document", "section") and not doc_id:
            raise NothingToLearnError(f"{level} round needs a {level} id")

        candidates = await self._candidates(kb_id, doc_id, part)
        # 已经删除的文档 (删除是先软删文档, 派生数据随后清理): 只留还在的
        names = await documents.filenames(self._db, sorted({c.doc_id for c in candidates}))
        chosen = spread([c for c in candidates if c.doc_id in names], MAX_PASSAGES)
        await self._fill_texts(chosen)
        states = await self.states(kb_id)
        passages: list[Passage] = []
        for c in chosen:
            if not c.text:
                continue
            passage: Passage = {
                "section_id": c.section_id,
                "section_title": c.title,
                "document_title": names[c.doc_id],
                "section_state": states.get(c.section_id, "new"),
                "text": c.text[:MAX_CHARS],
                # 节的文字 = 原文 [span) 去掉首尾空白 (_fill_texts 已把 span 收到一致):
                # 出处在这段文字里的位置 + char_start = 在整份文档里的位置
                "doc_id": c.doc_id,
                "char_start": c.span[0],
            }
            passages.append(passage)
        if not passages:
            raise NothingToLearnError("no indexed text in this scope")
        return passages

    async def _candidates(self, kb_id: str, doc_id: str | None, part: str) -> list[_Candidate]:
        """范围里的节 (只要标题和位置), 按文档, 顺序排. part 是节的序号 (空 = 范围里的所有节)."""
        if part and not part.isdecimal():
            return []
        rows = await documents.list_sections(
            self._db, kb_id, doc_id=doc_id, seq=int(part) if part else None
        )
        return [
            _Candidate(
                doc_id=str(r["doc_id"]),
                section_id=documents.make_section_id(r["doc_id"], r["seq"]),
                title=str(r["title"]),
                span=(int(r["char_start"]), int(r["char_end"])),
            )
            for r in rows
        ]

    async def _fill_texts(self, chosen: list[_Candidate]) -> None:
        """挑中的节才去读文字: 每份文档的规范文本只读一次."""
        full: dict[str, str] = {}
        for c in chosen:
            if c.doc_id not in full:
                parsed = await documents.get_text(self._db, c.doc_id)
                full[c.doc_id] = parsed.text if parsed else ""
            start, end = c.span
            raw = full[c.doc_id][start:end]
            c.text = raw.strip()
            # 区间也收到去掉首尾空白之后: 文字的第 0 个字 = 原文的第 span[0] 个字 (出处换算位置靠它)
            lead = len(raw) - len(raw.lstrip())
            c.span = (start + lead, start + lead + len(c.text))
