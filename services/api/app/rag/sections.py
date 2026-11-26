"""切节: 把一份文档的规范文本分成 5-12 节, 每节是原文里连续的一段. 纯函数, 不调模型.

学习的单位是 "文档 → 章节" (docs/ideas/learn/learning-loop.md 第三节).
一节 = 原文的 [char_start, char_end), 所有节首尾相接, 覆盖全文:
第 0 节从 0 开始, 每一节从上一节结束的地方开始, 最后一节到文本末尾.

三种来源:
  headings  有 Markdown 标题 (md, 以及转成 Markdown 的 docx): 用前一两级标题, 不用模型, 完全准确
  model     没有标题 (PDF, 纯文本): 模型按段落编号分节起名 (app/modules/documents/index/services/sectioning.py), 这里检查结果
  even      没有标题, 模型也用不了: 按段落均匀分, 标题取每节第一行
很短的文档 (SHORT_DOC 以内) 不分节, 整份算一节.

这个模块只做 "有标题时怎么分" 和 "怎么检查 / 怎么均匀分"; 调模型的部分在 app/modules/documents/index/services/sectioning.py.
"""

import math
import re
from collections.abc import Sequence
from dataclasses import dataclass
from typing import Literal

from app.rag.headers import Heading, headings

Method = Literal["headings", "model", "even", "whole"]

MIN_SECTIONS = 5
MAX_SECTIONS = 12
SHORT_DOC = 1500  # 少于这么多字的文档不分节
MIN_SECTION = 300  # 少于这么多字的节并进相邻的节
TITLE_CHARS = 60


@dataclass(frozen=True)
class SectionSpan:
    seq: int
    title: str
    char_start: int
    char_end: int


def check(spans: Sequence[SectionSpan], length: int) -> None:
    """不变量: 从 0 开始, 首尾相接, 到 length 结束, 每节非空, 有标题. 不满足就是代码写错了."""
    if not spans:
        raise ValueError("no sections")
    if spans[0].char_start != 0 or spans[-1].char_end != length:
        raise ValueError("sections must cover the whole text")
    for i, s in enumerate(spans):
        if s.seq != i or s.char_start >= s.char_end or not s.title.strip():
            raise ValueError(f"bad section {i}: {s}")
        if i and s.char_start != spans[i - 1].char_end:
            raise ValueError(f"sections {i - 1} and {i} are not contiguous")


def whole(text: str, title: str) -> list[SectionSpan]:
    return [SectionSpan(0, title[:TITLE_CHARS], 0, len(text))]


# ----------------------------------------------------------------------------- 有标题


def from_headings(text: str) -> list[SectionSpan] | None:
    """用标题分节. 没有可用的标题时返回 None (交给模型或均匀分).

    用哪几级: 出现的最高两级. 最高一级只出现一次 (通常是文档标题 "# xxx") 就跳过它, 用下面两级.
    两级分得太多 (超过 MAX_SECTIONS): 只用最高一级试试 - 但只有它能分出至少 MIN_SECTIONS 节时才用;
    否则 (比如 "一个 ## 下面二十个 ###", 或 "两个 # 各带八个 ##") 还是用两级,
    把最短的相邻两节合并到上限.
    """
    all_headings = headings(text)
    levels = sorted({h.level for h in all_headings})
    if levels and sum(h.level == levels[0] for h in all_headings) <= 1:
        levels = levels[1:]
    if not levels:
        return None

    two = _merge_short(_spans(text, [h for h in all_headings if h.level in levels[:2]]))
    if len(two) > MAX_SECTIONS:
        one = _merge_short(_spans(text, [h for h in all_headings if h.level == levels[0]]))
        two = one if len(one) >= MIN_SECTIONS else two
    spans = _merge_to(two, MAX_SECTIONS)
    if len(spans) < 2:
        return None
    return [SectionSpan(i, s.title, s.start, s.end) for i, s in enumerate(spans)]


@dataclass(frozen=True)
class _Span:
    """切节过程中的一节: 比 SectionSpan 多记标题的级别 (合并时要看谁是上一级)."""

    title: str
    level: int
    start: int
    end: int

    @property
    def size(self) -> int:
        return self.end - self.start


# 比较前去掉了空白和标点, 所以 "Table of Contents" 写成 tableofcontents
_TOC = re.compile(r"^(目录|目次|内容目录|contents|tableofcontents|toc)$", re.IGNORECASE)


def is_toc(title: str) -> bool:
    """ "目录" 这类标题: 下面只是一串标题的列表, 不是可以学的内容."""
    return bool(_TOC.match(re.sub(r"[\s:：#*_`]", "", title)))


def _spans(text: str, marks: list[Heading]) -> list[_Span]:
    """每个标题开始一节, 到下一个标题为止. 第一个标题之前的文字 (前言) 并进第一节.

    "目录" 那一节并进下一节 (用下一节的标题): 单独成节的话, 拿它出题全是 "目录里有哪几章".
    """
    starts = [h.start for h in marks]
    starts[0] = 0
    ends = [*starts[1:], len(text)]
    spans = [
        _Span(h.title.strip(), h.level, start, end)
        for h, start, end in zip(marks, starts, ends, strict=True)
        if end > start
    ]
    out: list[_Span] = []
    pending: int | None = None  # 前面有一节 "目录" 等着并进来: 记下它的起点
    for s in spans:
        if is_toc(s.title):
            pending = s.start if pending is None else pending
            continue
        out.append(_Span(s.title, s.level, s.start if pending is None else pending, s.end))
        pending = None
    if pending is not None:  # 目录在最后 (很少见): 并进前一节
        if not out:
            return spans
        last = out[-1]
        out[-1] = _Span(last.title, last.level, last.start, len(text))
    return out


def _merge_short(spans: list[_Span]) -> list[_Span]:
    """太短的节 (只有一个标题和一两句) 合并掉:

    - 它是下一节的上一级 ("## 第二章" 后面紧跟 "### 2.0"): 并进下一节, 标题 "第二章 · 2.0 …".
      并进前一节的话, "第二章" 这个标题就丢了, 还会挂在第一章的末尾
    - 否则并进前一节; 第一节没有前一节, 就并进下一节, 用下一节的标题
    """
    out: list[_Span] = []
    i = 0
    while i < len(spans):
        s = spans[i]
        nxt = spans[i + 1] if i + 1 < len(spans) else None
        if s.size >= MIN_SECTION:
            out.append(s)
        elif nxt is not None and (s.level < nxt.level or not out):
            title = f"{s.title} · {nxt.title}" if s.level < nxt.level else nxt.title
            spans = [*spans[: i + 1], _Span(title, s.level, s.start, nxt.end), *spans[i + 2 :]]
            # 合出来的这一节可能还是太短: 下一轮接着看它
        elif out:
            prev = out[-1]
            out[-1] = _Span(prev.title, prev.level, prev.start, s.end)
        else:
            out.append(s)  # 整篇只有这一节
        i += 1
    return out


def _merge_to(spans: list[_Span], limit: int) -> list[_Span]:
    """一直把 "合起来最短" 的相邻两节合并, 直到不超过 limit 节. 标题用前一节的."""
    spans = list(spans)
    while len(spans) > limit:
        i = min(range(len(spans) - 1), key=lambda k: spans[k + 1].end - spans[k].start)
        a, b = spans[i], spans[i + 1]
        spans[i : i + 2] = [_Span(a.title, min(a.level, b.level), a.start, b.end)]
    return spans


# ----------------------------------------------------------------------------- 没有标题


@dataclass(frozen=True)
class Paragraph:
    start: int
    text: str


_BLANK_LINES = re.compile(r"\n[ \t]*\n+")


MAX_PARAGRAPH = 1000  # 一 "段" 最多这么多字, 更长的继续往下拆
_LINE_END = re.compile(r"\n")
# 句末: 中文句号, 问号, 叹号, 分号; 英文的 . ! ? ; 后面跟着空白
_SENTENCE_END = re.compile(r"[。！？；]|[.!?;](?=\s)")


def paragraphs(text: str) -> list[Paragraph]:
    """分段, 记下每段在原文里的起点. 段是 "选分节边界" 的最小单位, 节只会从段的起点开始.

    先按空行分. 很多 PDF 抽出来的文字, 纯文本文件, 一整页都没有空行 - 只按空行分的话整篇是一段,
    后面既没法让模型挑边界, 也没法均匀分, 整篇只剩一节. 所以超过 MAX_PARAGRAPH 的段继续拆:
    先在换行处拆, 一行还太长就在句末拆; 拆出来的小块按顺序拼回不超过 MAX_PARAGRAPH 的段.
    """
    out: list[Paragraph] = []
    pos = 0
    for match in [*_BLANK_LINES.finditer(text), None]:
        end = match.start() if match else len(text)
        out += _split_long(text, pos, end)
        if match:
            pos = match.end()
    return out


def _split_long(text: str, start: int, end: int) -> list[Paragraph]:
    """把 text[start:end] 拆成不超过 MAX_PARAGRAPH 的段 (能不拆就不拆). 空白的不要."""
    if end - start <= MAX_PARAGRAPH:
        return _trimmed(text, [(start, end)])
    pieces: list[tuple[int, int]] = []
    for a, b in _cut(text, start, end, _LINE_END):
        pieces += _cut(text, a, b, _SENTENCE_END) if b - a > MAX_PARAGRAPH else [(a, b)]
    # 小块按顺序拼起来, 每段不超过 MAX_PARAGRAPH (一块本身超过的, 单独成段: 没有可拆的地方了)
    merged: list[tuple[int, int]] = []
    for a, b in pieces:
        if merged and b - merged[-1][0] <= MAX_PARAGRAPH:
            merged[-1] = (merged[-1][0], b)
        else:
            merged.append((a, b))
    return _trimmed(text, merged)


def _cut(text: str, start: int, end: int, pattern: re.Pattern[str]) -> list[tuple[int, int]]:
    """在 pattern 匹配到的地方之后切开 (切点留在前一块的末尾)."""
    bounds = [m.end() for m in pattern.finditer(text, start, end)]
    edges = [start, *[b for b in bounds if start < b < end], end]
    return [(a, b) for a, b in zip(edges, edges[1:], strict=False) if b > a]


def _trimmed(text: str, spans: list[tuple[int, int]]) -> list[Paragraph]:
    out: list[Paragraph] = []
    for a, b in spans:
        chunk = text[a:b]
        if chunk.strip():
            out.append(Paragraph(a + len(chunk) - len(chunk.lstrip()), chunk.strip()))
    return out


def target_count(length: int) -> int:
    """没有标题时分几节: 大约每 2500 字一节, 夹在 MIN_SECTIONS 和 MAX_SECTIONS 之间."""
    return max(MIN_SECTIONS, min(MAX_SECTIONS, math.ceil(length / 2500)))


def from_starts(
    text: str, paras: Sequence[Paragraph], starts: Sequence[tuple[int, str]]
) -> list[SectionSpan]:
    """按 "第几段开始一节 + 标题" 生成节 (模型的分法和均匀分都走这里).

    starts 里的段号从 0 开始, 必须从 0 开始, 严格递增, 不超出段数; 否则抛 ValueError.
    因为每节都是 "从这一段的起点到下一节的起点", 结果一定首尾相接, 覆盖全文.
    """
    indexes = [i for i, _ in starts]
    if not indexes or indexes[0] != 0:
        raise ValueError("the first section must start at paragraph 0")
    if any(b <= a for a, b in zip(indexes, indexes[1:], strict=False)):
        raise ValueError("section starts must be strictly increasing")
    if indexes[-1] >= len(paras):
        raise ValueError("section start beyond the last paragraph")
    bounds = [0, *(paras[i].start for i in indexes[1:]), len(text)]
    return [
        SectionSpan(
            seq, (title.strip() or f"Part {seq + 1}")[:TITLE_CHARS], bounds[seq], bounds[seq + 1]
        )
        for seq, (_, title) in enumerate(starts)
    ]


def evenly(text: str, paras: Sequence[Paragraph] | None = None) -> list[SectionSpan]:
    """均匀分 (模型用不了时的兜底): 按字数大致平均地在段落边界上切开, 标题取每节第一行."""
    paras = list(paras if paras is not None else paragraphs(text))
    n = min(target_count(len(text)), len(paras))
    if n < 2:
        return whole(text, _first_line(text) or "Part 1")
    starts = [0]
    for k in range(1, n):
        goal = len(text) * k / n
        nxt = next((i for i, p in enumerate(paras) if p.start >= goal), len(paras) - 1)
        if nxt > starts[-1]:
            starts.append(nxt)
    return from_starts(text, paras, [(i, _first_line(paras[i].text)) for i in starts])


def _first_line(text: str) -> str:
    line = text.strip().splitlines()[0] if text.strip() else ""
    return line[:TITLE_CHARS]


def lead_sentence(text: str) -> str:
    """一节的第一句 (跳过标题, 代码块, 表格行, 引用): 建议问题的骨架、演示版出题都用它. 没有就是空串."""
    for line in text.splitlines():
        line = line.strip()
        if not line or line.startswith(("#", "```", "|", "---", ">")):
            continue
        return re.split(r"(?<=[。！？.!?])\s", line)[0][:160]
    return ""
