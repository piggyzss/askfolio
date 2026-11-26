"""学习评测的纯函数: 读数据集, 算指标. 不调模型, 有单元测试 (tests/test_learn_eval.py)."""

import json
import re
from collections import Counter
from collections.abc import Sequence
from dataclasses import dataclass
from pathlib import Path

from app.modules.learn.graph.state import Passage, Source
from app.rag.sections import SectionSpan, check, from_headings

HERE = Path(__file__).parent
CORPUS = HERE.parent / "corpus"


@dataclass(frozen=True)
class GradingCase:
    """批改金标: 一节原文, 一道题和它的要点, 一个学生答案, 应得的结论.

    leak: 结论是 missing 时, 追问和 "漏了什么" 里不该出现的词 (出现了 = 把答案说出来了)
    """

    id: str
    doc: str
    section: str  # 这一节标题里的一段字 (用它在语料里找到这一节)
    question: str
    key_points: str
    answer: str
    expected: str
    leak: tuple[str, ...] = ()


def load_grading(path: Path = HERE / "grading.jsonl") -> list[GradingCase]:
    rows = [json.loads(line) for line in path.read_text().splitlines() if line.strip()]
    return [GradingCase(**{**r, "leak": tuple(r.get("leak", []))}) for r in rows]


def corpus_sections(doc: str) -> tuple[str, list[SectionSpan]]:
    """语料里一份文档的全文和按标题切出来的节 (语料都有标题)."""
    text = (CORPUS / doc).read_text()
    spans = from_headings(text)
    assert spans is not None, f"{doc} has no headings"
    return text, spans


def passage_for(doc: str, section: str) -> Passage:
    """按 "标题里的一段字" 找到语料里的一节, 做成出题 / 批改用的原文."""
    text, spans = corpus_sections(doc)
    span = next((s for s in spans if section in s.title), None)
    if span is None:
        raise KeyError(f"{doc}: no section titled like {section!r}")
    return passage_of(doc, text, span)


def passage_of(doc: str, text: str, span: SectionSpan) -> Passage:
    raw = text[span.char_start : span.char_end]
    return {
        "section_id": f"{doc}:{span.seq}",
        "section_title": span.title,
        "document_title": doc,
        "section_state": "new",
        "text": raw.strip(),
        "doc_id": doc,
        "char_start": span.char_start + len(raw) - len(raw.lstrip()),
    }


def section_ok(spans: Sequence[SectionSpan], length: int, low: int, high: int) -> bool:
    """切节合格: 首尾相接覆盖全文 (check), 节数在 [low, high] 之间."""
    try:
        check(spans, length)
    except ValueError:
        return False
    return low <= len(spans) <= high


def strip_headings(text: str) -> str:
    """把 Markdown 标题变成普通的一行字: 模拟 "没有标题的 PDF / 纯文本", 测模型切节."""
    return re.sub(r"^#{1,6}[ \t]+", "", text, flags=re.MULTILINE)


def grounded(source: Source, passage: Passage) -> bool:
    """出题给的出处真的在原文里 (找到了才会带上前后文; 只有 highlight 说明没找到)."""
    highlight = source["highlight"]
    return bool(highlight) and (
        highlight in passage["text"] or bool(source["before"] or source["after"])
    )


def leaked(text: str, terms: Sequence[str]) -> list[str]:
    return [t for t in terms if t and t in text]


def accuracy(pairs: Sequence[tuple[str, str]]) -> float:
    """(应得, 实际) 里一致的比例"""
    return sum(e == a for e, a in pairs) / len(pairs) if pairs else 0.0


def confusion(pairs: Sequence[tuple[str, str]]) -> dict[str, dict[str, int]]:
    """混淆表: 应得 → {实际: 次数}"""
    table: dict[str, Counter[str]] = {}
    for expected, actual in pairs:
        table.setdefault(expected, Counter())[actual] += 1
    return {e: dict(c) for e, c in sorted(table.items())}
