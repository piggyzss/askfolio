"""按样卷出的卷子 (exams 集合): 一套卷子一条, 题目、标准答案、作答、判分都在里面.

    { _id: "exm_...", owner_id, kb_id, title, minutes, locale, llm_source,
      parts: [{title, kind, points, instructions,
               questions: [{id, prompt, options, answer, accept, explanation, source}]}],
      created_at, submitted_at, answers: {题目 id: 答案}, result: {ExamResult} }

整套放一条: 卷子最多 8 部分 × 20 道, 一次读写, 用不着拆. 用户级数据, 删知识库、注销账号时一起删.
标准答案存在这里, 作答时的接口不返回 (service.view 只挑题面).
"""

from datetime import datetime
from typing import Any

from app.core.db import Database, MongoDoc

COLLECTION = "exams"


async def insert(db: Database, doc: MongoDoc) -> None:
    await db[COLLECTION].insert_one(doc)


async def get_owned(db: Database, owner_id: str, exam_id: str) -> dict[str, Any] | None:
    return await db[COLLECTION].find_one({"_id": exam_id, "owner_id": owner_id})


async def list_for_kb(db: Database, owner_id: str, kb_id: str, limit: int = 20) -> list[MongoDoc]:
    cursor = (
        db[COLLECTION]
        .find(
            {"owner_id": owner_id, "kb_id": kb_id},
            {"title": 1, "created_at": 1, "result.score": 1, "result.max_score": 1, "parts": 1},
        )
        .sort([("created_at", -1), ("_id", -1)])
        .limit(limit)
    )
    return await cursor.to_list(None)


async def save_answers(db: Database, exam_id: str, answers: dict[str, str]) -> bool:
    """先存作答 (还没交卷的才存): 批改失败时答案不丢, 用户重交一次就行."""
    result = await db[COLLECTION].update_one(
        {"_id": exam_id, "submitted_at": None}, {"$set": {"answers": answers}}
    )
    return result.matched_count == 1


async def finish(db: Database, exam_id: str, result: MongoDoc, now: datetime) -> bool:
    """写判分结果. 条件更新: 两个请求同时交卷, 只有一个写得进去."""
    r = await db[COLLECTION].update_one(
        {"_id": exam_id, "submitted_at": None},
        {"$set": {"result": result, "submitted_at": now}},
    )
    return r.modified_count == 1


async def delete_for_kb(db: Database, kb_id: str) -> None:
    await db[COLLECTION].delete_many({"kb_id": kb_id})


async def ensure_indexes(db: Database) -> None:
    await db[COLLECTION].create_index([("owner_id", 1), ("kb_id", 1), ("created_at", -1)])
    await db[COLLECTION].create_index("kb_id")  # 删知识库时
