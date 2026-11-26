"""知识点图谱生成结果的指标 (纯函数, 不调模型). 用法见 run.py.

每个指标都对应 docs/ideas/rag/concept-map-v2.md「还没做好的」里的一个问题:

    领域        几个领域、最大的有几个知识点、占全部的几成          → 领域偏大
    联系        整理提出几条跨领域联系、找到出处留下几条            → 联系被丢 (限流、引用对不上)
    两头都有证据 留下的联系里, 两端知识点各有一句原文的占几成      → 证据只有一边
    跨文档      留下的联系里, 两端出自不同文档的有几条              → 这张图最想回答的「文档之间怎么连」
    各文档节数  输入里每份文档占了几节                            → 最多只读 60 节, 后面的文档读不到
"""

from collections import Counter
from typing import Any


def measure(state: dict[str, Any]) -> dict[str, Any]:
    """state: pipeline.build_graph(...).ainvoke(...) 跑完的结果 (含输入的 sections)."""
    concepts: dict[str, dict[str, Any]] = state.get("concepts") or {}
    relations: list[dict[str, Any]] = state.get("relations") or []
    sections: list[dict[str, Any]] = state.get("sections") or []
    area = {k: c["community"] for k, c in concepts.items()}
    sizes = Counter(c["community"] for c in concepts.values() if not c.get("hub"))
    total = sum(sizes.values())

    links = [
        r
        for r in relations
        if r.get("kind") == "link" and area.get(r["source"]) != area.get(r["target"])
    ]
    kept = [r for r in links if r.get("evidence")]

    def sections_of(key: str) -> set[str]:
        return {m["section_id"] for m in concepts[key].get("mentions", [])}

    def docs_of(key: str) -> set[str]:
        return {m["doc_id"] for m in concepts[key].get("mentions", [])}

    def both_sides(r: dict[str, Any]) -> bool:
        quoted = {e["section_id"] for e in r["evidence"]}
        return bool(quoted & sections_of(r["source"])) and bool(quoted & sections_of(r["target"]))

    def cross_doc(r: dict[str, Any]) -> bool:
        a, b = docs_of(r["source"]), docs_of(r["target"])
        return bool(a and b) and not (a & b)

    return {
        "organized": bool(state.get("organized")),
        "fix_rounds": state.get("rounds", 0),
        "issues_left": len(state.get("issues") or []),
        "concepts": total,
        "areas": len(sizes),
        "largest_area": max(sizes.values(), default=0),
        "largest_share": round(max(sizes.values(), default=0) / total, 2) if total else 0,
        "links_proposed": len(links),
        "links_kept": len(kept),
        "two_sided": sum(both_sides(r) for r in kept),
        "cross_doc": sum(cross_doc(r) for r in kept),
        "sections_per_doc": dict(Counter(s["doc_id"] for s in sections)),
    }


# 越大越好 / 越小越好 (和基线比时标 ↑↓ 用); 不在这里的只列出来
HIGHER = {"links_proposed", "links_kept", "two_sided", "cross_doc", "areas"}
LOWER = {"issues_left", "largest_area", "largest_share", "fix_rounds"}


def compare(now: dict[str, Any], base: dict[str, Any] | None) -> list[tuple[str, Any, Any, str]]:
    """(指标, 这次, 基线, 好 / 差 / 空). 基线没有的指标只列这次."""
    rows = []
    for key, value in now.items():
        if isinstance(value, dict):
            continue
        old = (base or {}).get(key)
        mark = ""
        if isinstance(value, int | float) and isinstance(old, int | float) and value != old:
            better = value > old if key in HIGHER else value < old if key in LOWER else None
            mark = "" if better is None else ("好" if better else "差")
        rows.append((key, value, old, mark))
    return rows
