"""给每条联系找出处 (纯函数, 不碰数据库, 不调模型; 调模型在 pipeline.py 的 evidence 节点).
设计见 docs/ideas/rag/concept-map-v2.md: 这张图要回答「这两个知识点是怎么联系起来的、出处在哪」.

整理那一步 (organize.py) 只看得到概念列表, 看不到原文, 给的联系是「猜」的. 这一步把每条联系两端的概念
出现过的章节原文交给模型, 让它从原文里各摘一句作为证据, 再写一句为什么相连; 然后用代码去原文里逐字核对:

    batches(links, concepts, sections)  → 一批批要问的 (每批几条联系 + 它们用到的章节原文)
    message(batch)                      → 给模型的输入
    verify(reply, batch)                → 核对过的证据: 引用必须在那一节原文里找得到 (忽略空白差异),
                                          找得到就换算成全文位置 (点了能在原文里标亮); 一句都对不上的联系丢掉

联系只保留「有据可查」的: 模型说不出原文依据, 或者引用是它编的, 这条联系就不画.
"""

import re
from collections.abc import Callable
from typing import Any

from app.modules.knowledge_graph.shapes import (
    Concepts,
    EvidenceBatch,
    Proof,
    Quote,
    Relation,
    SectionInput,
)

LINKS_PER_BATCH = 6
SECTIONS_PER_SIDE = 2  # 每个概念最多看它出现过的两节
EXCERPT_CHARS = 1500

_WS = re.compile(r"\s+")


def _norm(text: str) -> str:
    return _WS.sub(" ", text).strip()


def batches(
    links: list[Relation],
    concepts: Concepts,
    sections: list[SectionInput],
) -> list[EvidenceBatch]:
    """每批: {"links": [{id, source, target, label}], "sections": {label: section}}. 两端都没有出处的联系跳过."""
    by_id = {s["section_id"]: s for s in sections}
    out: list[EvidenceBatch] = []
    current: EvidenceBatch = {"links": [], "sections": {}}
    for i, link in enumerate(links):
        picked: list[SectionInput] = []
        for end in ("source", "target"):
            mentions = concepts[link[end]]["mentions"][:SECTIONS_PER_SIDE]
            picked += [by_id[m["section_id"]] for m in mentions if m["section_id"] in by_id]
        if not picked:
            continue
        labels = current["sections"]
        for s in picked:
            if s["section_id"] not in {x["section_id"] for x in labels.values()}:
                labels[f"S{len(labels) + 1}"] = s
        current["links"].append(
            {
                "id": i,
                "source": concepts[link["source"]]["name"],
                "target": concepts[link["target"]]["name"],
                "label": link.get("label") or "",
            }
        )
        if len(current["links"]) >= LINKS_PER_BATCH:
            out.append(current)
            current = {"links": [], "sections": {}}
    if current["links"]:
        out.append(current)
    return out


def message(batch: EvidenceBatch) -> str:
    sections = "\n\n".join(
        f'<section label="{label}" title="{s["title"]}">\n{s["text"][:EXCERPT_CHARS]}\n</section>'
        for label, s in batch["sections"].items()
    )
    links = "\n".join(
        f"- id {x['id']}: {x['source']} → {x['target']} ({x['label']})" for x in batch["links"]
    )
    return f"{sections}\n\nLinks to check:\n{links}"


def verify(reply: Any, batch: EvidenceBatch) -> dict[int, Proof]:
    """联系 id → {"why": ..., "evidence": [{doc_id, section_id, title, quote, char_start, char_end}]}.
    只留引用在原文里找得到的; 一句都对不上 → 这条联系不在结果里 (调用方丢掉它)."""
    if not isinstance(reply, dict):
        return {}
    wanted = {x["id"] for x in batch["links"]}
    out: dict[int, Proof] = {}
    for item in reply.get("links") or []:
        if not isinstance(item, dict) or item.get("supported") is False:
            continue
        try:
            link_id = int(str(item.get("id")))
        except (TypeError, ValueError):
            continue
        if link_id not in wanted:
            continue
        evidence: list[Quote] = []
        for q in item.get("quotes") or []:
            if not isinstance(q, dict):
                continue
            section = batch["sections"].get(str(q.get("section")))
            found = _locate(str(q.get("quote") or ""), section)
            if found and all(e["char_start"] != found["char_start"] for e in evidence):
                evidence.append(found)
        if evidence:
            why = str(item.get("why") or "").strip()[:200]
            out[link_id] = {"why": why or None, "evidence": evidence[:3]}
    return out


def _locate(quote: str, section: SectionInput | None) -> Quote | None:
    """引用在这一节原文里的位置. 先按原样找 (空白差异不算); 找不到再只比文字和数字 (标点、箭头、Markdown 记号
    这些模型常常改掉的不算) 找一次. 都找不到 (模型改了字或者编的) → None. 找到了换算回原文的准确位置."""
    if section is None or len(_norm(quote)) < 6:
        return None
    text = section["text"]
    span = _find(text, quote, keep=lambda ch: True) or _find(text, quote, keep=str.isalnum)
    if span is None:
        return None
    start, end = span
    base = int(section.get("char_start", 0))
    return {
        "doc_id": section["doc_id"],
        "section_id": section["section_id"],
        "title": section["title"],
        "quote": text[start:end],
        "char_start": base + start,
        "char_end": base + end,
    }


def _find(text: str, quote: str, keep: Callable[[str], bool]) -> tuple[int, int] | None:
    """在 text 里找 quote: 两边都只留 keep 认的字符 (连续空白算一个空格), 找到后返回原文里的 [开始, 结束)."""

    def squash(s: str) -> tuple[str, list[int]]:
        flat: list[str] = []
        index: list[int] = []
        prev_space = False
        for i, ch in enumerate(s):
            if ch.isspace():
                if prev_space or keep is str.isalnum:
                    continue
                flat.append(" ")
                prev_space = True
            elif keep(ch):
                flat.append(ch.casefold() if keep is str.isalnum else ch)
                prev_space = False
            else:
                continue
            index.append(i)
        return "".join(flat), index

    flat_text, index = squash(text)
    flat_quote, _ = squash(quote)
    flat_quote = flat_quote.strip()
    if len(flat_quote) < 6:
        return None
    at = flat_text.find(flat_quote)
    if at < 0:
        return None
    return index[at], index[at + len(flat_quote) - 1] + 1
