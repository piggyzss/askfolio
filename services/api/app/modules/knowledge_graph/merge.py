"""生成图谱的两步纯计算: 原文分批 (抽取前), 各批结果合并 (抽取后). 不碰数据库, 不调模型."""

from typing import Any

from app.modules.knowledge_graph.communities import key_of
from app.modules.knowledge_graph.shapes import Concepts, Relation, SectionInput

Batch = list[SectionInput]

BATCH_CHARS = 7000
RELATION_TYPES = ("is_a", "part_of", "depends_on", "confused_with", "related_to")


def batches(sections: list[SectionInput]) -> list[Batch]:
    """按顺序装批, 一批的原文约 BATCH_CHARS 字 (装下一节会超就另起一批)."""
    out: list[Batch] = [[]]
    size = 0
    for s in sections:
        if out[-1] and size + len(s["text"]) > BATCH_CHARS:
            out.append([])
            size = 0
        out[-1].append(s)
        size += len(s["text"])
    return [b for b in out if b]


def merge(results: list[tuple[Batch, Any]]) -> tuple[Concepts, list[Relation]]:
    """各批的抽取结果 (这一批的原文, 模型回的 JSON) → 合并后的概念 (按规范化的名字) 和去重后的关系.

    每一项都校验: 名字为空、类型不认识、关系的两头不是抽出来的概念、自己指向自己 → 丢掉.
    """
    concepts: Concepts = {}
    pending: list[tuple[str, str, str, str | None]] = []
    for batch, data in results:
        if not isinstance(data, dict):
            continue
        labels = {f"S{i}": s for i, s in enumerate(batch, 1)}
        for c in data.get("concepts") or []:
            if not isinstance(c, dict):
                continue
            name = str(c.get("name") or "").strip()[:80]
            key = key_of(name)
            if not key:
                continue
            entry = concepts.setdefault(
                key,
                {"key": key, "name": name, "description": "", "mentions": []},
            )
            if not entry["description"]:
                entry["description"] = str(c.get("description") or "").strip()[:300]
            seen = {m["section_id"] for m in entry["mentions"]}
            for label in c.get("sections") or []:
                s = labels.get(str(label))
                if s and s["section_id"] not in seen:
                    entry["mentions"].append(
                        {"doc_id": s["doc_id"], "section_id": s["section_id"], "title": s["title"]}
                    )
                    seen.add(s["section_id"])
        for r in data.get("relations") or []:
            if not isinstance(r, dict) or r.get("type") not in RELATION_TYPES:
                continue
            s = labels.get(str(r.get("section")))
            pending.append(
                (
                    key_of(str(r.get("source") or "")),
                    key_of(str(r.get("target") or "")),
                    str(r["type"]),
                    s["section_id"] if s else None,
                )
            )
    relations: list[Relation] = []
    seen_edges: set[tuple[str, str, str]] = set()
    for src, tgt, typ, section in pending:
        if src not in concepts or tgt not in concepts or src == tgt:
            continue
        # 「容易混淆」没有方向: A–B 和 B–A 算同一条
        edge = (min(src, tgt), max(src, tgt), typ) if typ == "confused_with" else (src, tgt, typ)
        if edge in seen_edges:
            continue
        seen_edges.add(edge)
        relations.append({"source": src, "target": tgt, "type": typ, "section_id": section})
    return concepts, relations
