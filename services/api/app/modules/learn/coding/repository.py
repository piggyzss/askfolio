"""编程题 (coding_exercises 集合): 一道题一条. 参考答案和全部测试只在这里, 接口不返回.

    { _id: "cod_...", owner_id, kb_id, section_id, section_title, title, prompt, function_name,
      starter_code, reference_solution, tests: [{call, expected}], explanation, llm_source,
      attempts, solved, last_code, created_at }

删知识库、注销账号时一起删.
"""

from typing import Any

from app.core.db import Database, MongoDoc

COLLECTION = "coding_exercises"


async def insert(db: Database, doc: MongoDoc) -> None:
    await db[COLLECTION].insert_one(doc)


async def get_owned(db: Database, owner_id: str, exercise_id: str) -> dict[str, Any] | None:
    return await db[COLLECTION].find_one({"_id": exercise_id, "owner_id": owner_id})


async def record_attempt(db: Database, exercise_id: str, code: str, solved: bool) -> None:
    fields: MongoDoc = {"last_code": code}
    if solved:
        fields["solved"] = True
    await db[COLLECTION].update_one({"_id": exercise_id}, {"$set": fields, "$inc": {"attempts": 1}})


async def delete_for_kb(db: Database, kb_id: str) -> None:
    await db[COLLECTION].delete_many({"kb_id": kb_id})


async def ensure_indexes(db: Database) -> None:
    await db[COLLECTION].create_index([("owner_id", 1), ("kb_id", 1), ("created_at", -1)])
    await db[COLLECTION].create_index("kb_id")
