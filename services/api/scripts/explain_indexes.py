"""Day 2 实验: 同一个查询, 四种索引, 用 explain() 看 Mongo 到底干了多少活.

运行: cd services/api && uv run python scripts/explain_indexes.py
用独立的库 askfolio_explain, 跑完即删, 不碰开发库.

被测查询就是文档列表页:
  find({owner_id, kb_id}).sort({created_at: -1, _id: -1}).limit(20)
"""

from datetime import UTC, datetime, timedelta
from typing import Any

from pymongo import MongoClient

OWNERS, KBS_PER_OWNER, DOCS_PER_KB = 50, 5, 40  # 共 10,000 条

INDEXES: dict[str, list[tuple[str, int]] | None] = {
    "无索引": None,
    "ESR 正确顺序 (owner_id, kb_id, created_at, _id)": [
        ("owner_id", 1), ("kb_id", 1), ("created_at", -1), ("_id", -1)
    ],
    "排序字段在前 (created_at, owner_id, kb_id)": [
        ("created_at", -1), ("owner_id", 1), ("kb_id", 1)
    ],
    "只有等值字段 (owner_id, kb_id)": [("owner_id", 1), ("kb_id", 1)],
}


def stages(plan: dict[str, Any]) -> list[str]:
    """把 winningPlan 的嵌套结构拍平成 [LIMIT, FETCH, IXSCAN] 这样的链."""
    out = [plan["stage"]]
    if "inputStage" in plan:
        out += stages(plan["inputStage"])
    return out


def main() -> None:
    client: MongoClient[dict[str, Any]] = MongoClient("mongodb://localhost:27017")
    db = client["askfolio_explain"]
    coll = db["documents"]
    coll.drop()

    t0 = datetime(2026, 1, 1, tzinfo=UTC)
    coll.insert_many(
        [
            {
                "owner_id": f"u{o}",
                "kb_id": f"kb{k}",
                "filename": f"{i}.md",
                "created_at": t0 + timedelta(minutes=(o * 1000 + k * 100 + i)),
            }
            for o in range(OWNERS)
            for k in range(KBS_PER_OWNER)
            for i in range(DOCS_PER_KB)
        ]
    )
    query = {"owner_id": "u7", "kb_id": "kb3"}
    sort = [("created_at", -1), ("_id", -1)]
    print(f"集合共 {coll.estimated_document_count()} 条，目标知识库 {DOCS_PER_KB} 条，取前 20\n")

    for label, keys in INDEXES.items():
        coll.drop_indexes()
        hint: Any = {"$natural": 1}
        if keys is not None:
            hint = coll.create_index(keys)
        explain = coll.find(query).sort(sort).limit(20).hint(hint).explain()
        stats = explain["executionStats"]
        chain = stages(explain["queryPlanner"]["winningPlan"])
        print(f"■ {label}")
        print(f"  计划: {' → '.join(chain)}")
        print(
            f"  扫描索引键 {stats['totalKeysExamined']:>6}   "
            f"读取文档 {stats['totalDocsExamined']:>6}   返回 {stats['nReturned']}   "
            f"内存排序 {'是' if 'SORT' in chain else '否'}\n"
        )

    client.drop_database("askfolio_explain")


if __name__ == "__main__":
    main()
