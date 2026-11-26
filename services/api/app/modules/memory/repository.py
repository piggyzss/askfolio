"""记忆的存储: 两个集合, 都按用户.

    memories         { _id, owner_id, kb_id | null, kind, text, created_at, updated_at,
                       last_used_at, uses }
    memory_settings  { _id: 用户 id, enabled, last_consolidated_at }

改和删都带 owner_id: 只能动自己的. 注销账号时一起删 (登记在 auth 的 user_data), 删知识库时删它的那些.
"""

from datetime import datetime
from typing import Any

from bson import ObjectId

from app.core.db import Database, MongoDoc, parse_object_id
from app.modules.memory.schemas import Memory, MemorySettings

COLLECTION = "memories"
SETTINGS = "memory_settings"


def _to_model(doc: MongoDoc) -> Memory:
    return Memory(
        id=str(doc["_id"]),
        kind=doc["kind"],
        text=doc["text"],
        kb_id=doc.get("kb_id"),
        created_at=doc["created_at"],
        updated_at=doc["updated_at"],
        last_used_at=doc.get("last_used_at"),
    )


async def list_for(db: Database, owner_id: str, kb_id: str | None = None) -> list[Memory]:
    """全部记忆, 新改过的在前. 给了 kb_id 时只要这个知识库的和全局的."""
    query: MongoDoc = {"owner_id": owner_id}
    if kb_id is not None:
        query["kb_id"] = {"$in": [kb_id, None]}
    cursor = db[COLLECTION].find(query).sort([("updated_at", -1), ("_id", -1)])
    return [_to_model(d) async for d in cursor]


async def count(db: Database, owner_id: str) -> int:
    return await db[COLLECTION].count_documents({"owner_id": owner_id})


async def insert(
    db: Database, owner_id: str, kind: str, text: str, kb_id: str | None, now: datetime
) -> str:
    doc = {
        "owner_id": owner_id,
        "kb_id": kb_id,
        "kind": kind,
        "text": text,
        "created_at": now,
        "updated_at": now,
        "last_used_at": None,
        "uses": 0,
    }
    result = await db[COLLECTION].insert_one(doc)
    return str(result.inserted_id)


async def update_text(
    db: Database, owner_id: str, memory_id: str, text: str, now: datetime
) -> bool:
    oid = parse_object_id(memory_id)
    if oid is None:
        return False
    r = await db[COLLECTION].update_one(
        {"_id": oid, "owner_id": owner_id}, {"$set": {"text": text, "updated_at": now}}
    )
    return r.matched_count == 1


async def delete(db: Database, owner_id: str, memory_id: str) -> bool:
    oid = parse_object_id(memory_id)
    if oid is None:
        return False
    r = await db[COLLECTION].delete_one({"_id": oid, "owner_id": owner_id})
    return r.deleted_count == 1


async def delete_all(db: Database, owner_id: str) -> None:
    await db[COLLECTION].delete_many({"owner_id": owner_id})


async def mark_used(db: Database, ids: list[str], now: datetime) -> None:
    oids = [ObjectId(i) for i in ids]
    if oids:
        await db[COLLECTION].update_many(
            {"_id": {"$in": oids}}, {"$set": {"last_used_at": now}, "$inc": {"uses": 1}}
        )


async def delete_for_kb(db: Database, kb_id: str) -> None:
    await db[COLLECTION].delete_many({"kb_id": kb_id})


async def get_settings(db: Database, owner_id: str) -> MemorySettings:
    doc: dict[str, Any] | None = await db[SETTINGS].find_one({"_id": owner_id})
    return MemorySettings(**{k: v for k, v in (doc or {}).items() if k != "_id"})


async def set_enabled(db: Database, owner_id: str, enabled: bool) -> None:
    await db[SETTINGS].update_one({"_id": owner_id}, {"$set": {"enabled": enabled}}, upsert=True)


async def set_consolidated(db: Database, owner_id: str, at: datetime) -> None:
    await db[SETTINGS].update_one(
        {"_id": owner_id}, {"$set": {"last_consolidated_at": at}}, upsert=True
    )


async def ensure_indexes(db: Database) -> None:
    await db[COLLECTION].create_index([("owner_id", 1), ("updated_at", -1)])
    await db[COLLECTION].create_index("kb_id")  # 删知识库时
