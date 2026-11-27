"""知识点图谱的存储: 一个知识库一份图, 每次生成整份替换.

    graph_builds    { _id: kb_id, owner_id, status, error, progress, started_at, built_at,
                      communities: [{id, title, summary, size}] }
    graph_concepts  { kb_id, key, name, description, community, degree, mentions: [...] }
    graph_relations { kb_id, source, target, type, section_id }

为什么不用图数据库: 一个知识库的图只有几十到几百个概念, 整份读进内存处理就够了;
多跳查询 (A 的邻居的邻居) 在 Python 里做, 或者用 Mongo 的 $graphLookup. 少引入一个数据库.
删知识库时一起删 (graph 模块的 api.delete_for_kb).
"""

from collections.abc import Mapping, Sequence
from datetime import datetime
from typing import Any

from app.core.db import Database, MongoDoc

BUILDS = "graph_builds"
CONCEPTS = "graph_concepts"
RELATIONS = "graph_relations"


async def get_build(db: Database, kb_id: str) -> dict[str, Any] | None:
    return await db[BUILDS].find_one({"_id": kb_id})


async def set_build(db: Database, kb_id: str, fields: MongoDoc) -> None:
    await db[BUILDS].update_one({"_id": kb_id}, {"$set": fields}, upsert=True)


async def replace_graph(
    db: Database,
    kb_id: str,
    concepts: Sequence[Mapping[str, Any]],
    relations: Sequence[Mapping[str, Any]],
) -> None:
    await db[CONCEPTS].delete_many({"kb_id": kb_id})
    await db[RELATIONS].delete_many({"kb_id": kb_id})
    if concepts:
        await db[CONCEPTS].insert_many([{**c, "kb_id": kb_id} for c in concepts])
    if relations:
        await db[RELATIONS].insert_many([{**r, "kb_id": kb_id} for r in relations])


async def concepts(db: Database, kb_id: str) -> list[MongoDoc]:
    return await db[CONCEPTS].find({"kb_id": kb_id}, {"_id": 0}).to_list(None)


async def relations(db: Database, kb_id: str) -> list[MongoDoc]:
    return await db[RELATIONS].find({"kb_id": kb_id}, {"_id": 0}).to_list(None)


async def delete_for_kb(db: Database, kb_id: str) -> None:
    for coll in (BUILDS, CONCEPTS, RELATIONS):
        key = "_id" if coll == BUILDS else "kb_id"
        await db[coll].delete_many({key: kb_id})


async def ensure_indexes(db: Database) -> None:
    await db[CONCEPTS].create_index([("kb_id", 1), ("key", 1)])
    await db[RELATIONS].create_index([("kb_id", 1), ("source", 1)])
    await db[BUILDS].create_index("owner_id")


def started_at(build: dict[str, Any] | None) -> datetime | None:
    return (build or {}).get("started_at")
