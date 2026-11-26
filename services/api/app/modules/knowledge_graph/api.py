"""知识点图谱对外公开的: 给智能体工具用的两个查询 (列出主题、查一个概念的关系), 删除通知."""

from typing import Any

from app.core.db import Database
from app.modules.knowledge_graph import repository as _repo
from app.modules.knowledge_graph.communities import key_of

__all__ = ["concept_neighbors", "delete_for_kb", "topics"]


async def delete_for_kb(db: Database, kb_id: str) -> None:
    await _repo.delete_for_kb(db, kb_id)


async def topics(db: Database, kb_id: str) -> list[dict[str, Any]] | None:
    """各组 (社区) 的标题、摘要和组里的概念. 还没生成图谱 → None."""
    build = await _repo.get_build(db, kb_id)
    if not build or build.get("status") != "ready":
        return None
    concepts = await _repo.concepts(db, kb_id)
    out: list[dict[str, Any]] = []
    for c in build.get("communities", []):
        names = [x["name"] for x in concepts if x["community"] == c["id"]]
        out.append({**c, "concepts": names})
    return out


async def concept_neighbors(
    db: Database, kb_id: str, name: str
) -> tuple[dict[str, Any], list[dict[str, Any]]] | None:
    """一个概念 (按名字, 规范化后匹配) 和它的全部关系. 找不到 → None."""
    concepts = {c["key"]: c for c in await _repo.concepts(db, kb_id)}
    concept = concepts.get(key_of(name))
    if concept is None:
        return None
    rels = [
        {
            "source": concepts[r["source"]]["name"],
            "type": r["type"],
            "target": concepts[r["target"]]["name"],
            "section_id": r.get("section_id"),
        }
        for r in await _repo.relations(db, kb_id)
        if concept["key"] in (r["source"], r["target"])
        and r["source"] in concepts
        and r["target"] in concepts
    ]
    return concept, rels
