"""最终答案引用结构的确定性评测。

这里只检查答案中的引用编号是否存在、正文是否带有引用。
它不判断引用内容是否真正支持论断，也不评价答案的事实正确性。
"""

import re
from collections.abc import Sequence
from dataclasses import dataclass

_CITATION = re.compile(r"\[(\d+)\]")
_LIST_ITEM = re.compile(r"^\s*(?:[-*+]\s+|\d+[.)]\s+)")
_HEADING = re.compile(r"^\s{0,3}#{1,6}\s")
_FENCE = re.compile(r"^\s*(```+|~~~+)")


@dataclass(frozen=True)
class CitationScore:
    """引用编号有效性与正文引用覆盖率；不代表语义上的引用支持关系。"""

    citations: int
    valid_citations: int
    invalid_citations: int
    citation_units: int
    cited_units: int
    uncited_units: int
    reference_validity_rate: float | None
    coverage_rate: float | None


def _prose_units(answer: str) -> list[str]:
    """提取待检查的正文段落和列表项，忽略标题、空行及 fenced code。"""
    units: list[str] = []
    paragraph: list[str] = []
    in_fence = False

    def flush_paragraph() -> None:
        if paragraph:
            units.append(" ".join(paragraph))
            paragraph.clear()

    for line in answer.splitlines():
        fence = _FENCE.match(line)
        if fence:
            flush_paragraph()
            in_fence = not in_fence
            continue
        if in_fence:
            continue

        stripped = line.strip()
        if not stripped:
            flush_paragraph()
        elif _HEADING.match(stripped):
            flush_paragraph()
        elif _LIST_ITEM.match(stripped):
            flush_paragraph()
            units.append(stripped)
        else:
            paragraph.append(stripped)

    flush_paragraph()
    return units


def score_citations(answer: str, source_numbers: Sequence[int]) -> CitationScore:
    """检查引用编号是否对应本次回答的 Sources，并统计正文引用覆盖。

    reference_validity_rate = 有效引用编号出现次数 / 全部引用编号出现次数。
    coverage_rate = 至少含一个有效引用的正文段落或列表项 / 正文段落和列表项数。

    没有引用时 reference_validity_rate 为 None；没有可评估正文时 coverage_rate 为 None。
    标题和代码块不进入正文覆盖率分母。
    """
    units = _prose_units(answer)
    available = {number for number in source_numbers if number > 0}
    unit_citations = [_CITATION.findall(unit) for unit in units]
    all_citations = [number for citations in unit_citations for number in citations]
    valid = sum(int(number) in available for number in all_citations)
    cited_units = sum(
        any(int(number) in available for number in citations)
        for citations in unit_citations
    )
    total = len(all_citations)
    return CitationScore(
        citations=total,
        valid_citations=valid,
        invalid_citations=total - valid,
        citation_units=len(units),
        cited_units=cited_units,
        uncited_units=len(units) - cited_units,
        reference_validity_rate=round(valid / total, 3) if total else None,
        coverage_rate=round(cited_units / len(units), 3) if units else None,
    )



def summarize_citations(scores: Sequence[CitationScore]) -> dict[str, int | float | None]:
    """按引用总数和正文单元总数汇总，避免对每题百分比做简单平均。"""
    citations = sum(item.citations for item in scores)
    valid = sum(item.valid_citations for item in scores)
    units = sum(item.citation_units for item in scores)
    cited_units = sum(item.cited_units for item in scores)
    return {
        "answers_evaluated": len(scores),
        "citations_checked": citations,
        "valid_citations": valid,
        "invalid_citations": citations - valid,
        "reference_validity_rate": round(valid / citations, 3) if citations else None,
        "citation_units": units,
        "cited_units": cited_units,
        "uncited_units": units - cited_units,
        "coverage_rate": round(cited_units / units, 3) if units else None,
    }
