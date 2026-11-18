"""取要考的原文 (PassageSource 的真实现): 按章节取.

一段原文 = 一节 (document_sections, 索引时切好的, 见 app/learn/sectioning.py):
  section_id     "文档 id:节的序号"
  section_title  节的标题
  text           规范文本里这一节的那一段 (超过 MAX_CHARS 只取开头)
  section_state  这个人这一节的掌握程度 (从作答记录算, app/learn/progress.py); 自动选题型看它

还没切过节的文档 (Day 12 之前索引的, 还没跑 scripts/backfill_sections.py): 退回 "一个父块当一节",
section_id 是 "文档 id:p父块序号" (多一个 p, 和节的序号区分开).

范围:
  section   就这一节
  document  这份文档的各节
  mixed / question   整个知识库的各节 (question = 从 Ask 带来的一问, 以后改成按这个问题检索相关的节)
最多取 MAX_PASSAGES 段, 均匀地从头到尾挑 (不只考开头).
"""

from collections.abc import Collection
from dataclasses import dataclass
from typing import Any, cast

from app.db import Database
from app.errors import NothingToLearnError
from app.learn.progress import Answer, SectionState, section_state
from app.learn.state import Passage, Scope
from app.rag.headers import headings
from app.rag.sections import TITLE_CHARS
from app.repositories import chunks, documents, learn_answers, learn_rounds, texts
from app.repositories import sections as section_repo

MAX_PASSAGES = 10
MAX_CHARS = 4000


def section_title(text: str, seq: int) -> str:
    """父块当一节时的标题: 里面的第一个 Markdown 标题 (代码块里的 # 注释不算), 没有就 "Part N"."""
    found = headings(text)
    return found[0].title[:TITLE_CHARS] if found else f"Part {seq + 1}"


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
    """候选的一节. 节只带位置 (挑中了才去读文字); 退回父块时文字已经在手上."""

    doc_id: str
    section_id: str
    title: str
    span: tuple[int, int] | None = None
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
        doc_id, part = section_repo.split_section_id(section_id)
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
            doc_id, part = section_repo.split_section_id(scope.get("section_id") or "")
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
            }
            # 节的文字 = 原文 [span) 去掉首尾空白 (_fill_texts 已把 span 收到一致); 父块没有准确位置
            if c.span:
                passage |= {"doc_id": c.doc_id, "char_start": c.span[0]}
            passages.append(passage)
        if not passages:
            raise NothingToLearnError("no indexed text in this scope")
        return passages

    async def _candidates(self, kb_id: str, doc_id: str | None, part: str) -> list[_Candidate]:
        """范围里的节 (只要标题和位置): 有节的文档用节, 还没切节的文档退回父块. 按文档, 顺序排."""
        if part.startswith("p"):  # 指定了某个父块 (这份文档还没切节时的 section_id)
            seq = int(part[1:]) if part[1:].isdigit() else -1
            return self._from_parents(
                await chunks.list_parents(self._db, kb_id, doc_id=doc_id, seq=seq)
            )
        if part and not part.isdecimal():
            return []
        rows = await section_repo.list_for(
            self._db, kb_id, doc_id=doc_id, seq=int(part) if part else None
        )
        out = [
            _Candidate(
                doc_id=str(r["doc_id"]),
                section_id=section_repo.make_section_id(r["doc_id"], r["seq"]),
                title=str(r["title"]),
                span=(int(r["char_start"]), int(r["char_end"])),
            )
            for r in rows
        ]
        if part:
            return out  # 要的是某一节: 找到了就是它, 没找到就没有
        # 退回父块: 只查还没有节的文档
        have = {c.doc_id for c in out}
        parents = await chunks.list_parents(self._db, kb_id, doc_id=doc_id, exclude_docs=have)
        out += self._from_parents([p for p in parents if str(p["doc_id"]) not in have])
        out.sort(key=lambda c: c.doc_id)  # 稳定排序: 同一文档内保持原来的顺序
        return out

    @staticmethod
    def _from_parents(rows: list[dict[str, Any]]) -> list[_Candidate]:
        return [
            _Candidate(
                doc_id=str(p["doc_id"]),
                section_id=section_repo.make_section_id(p["doc_id"], f"p{p['seq']}"),
                title=section_title(str(p["text"]), int(p["seq"])),
                text=str(p["text"]),
            )
            for p in rows
        ]

    async def _fill_texts(self, chosen: list[_Candidate]) -> None:
        """挑中的节才去读文字: 每份文档的规范文本只读一次."""
        full: dict[str, str] = {}
        for c in chosen:
            if c.span is None:
                continue
            if c.doc_id not in full:
                parsed = await texts.get(self._db, c.doc_id)
                full[c.doc_id] = parsed.text if parsed else ""
            start, end = c.span
            raw = full[c.doc_id][start:end]
            c.text = raw.strip()
            # 区间也收到去掉首尾空白之后: 文字的第 0 个字 = 原文的第 span[0] 个字 (出处换算位置靠它)
            lead = len(raw) - len(raw.lstrip())
            c.span = (start + lead, start + lead + len(c.text))
