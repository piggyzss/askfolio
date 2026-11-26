"""问答历史: 主人在知识库里问过的问题和回答, 给 Ask 面板的 History 抽屉用.

为什么不和 llm_usage 放在一起:
  llm_usage 是账本 (每次调用花了多少 token), 只增不改, 用来算额度和成本;
  历史是给用户看的内容 (问题和回答的全文). 两者生命周期不同 -
  知识库删了, 历史跟着删; 账本还要留着对账. 合在一张表里, 删一个就伤到另一个,
  账本里也会多出大段文字. 需要 token 数时按 usage_id 去 llm_usage 查, 不重复存.

存什么:
  completed  正常说完 (包括被长度上限截断, 模型自己停下的那种)
  stopped    用户中途点了停止: 存已经生成的部分
  不存: 流到一半出错的回答 (半截错误内容没有保留价值), 开始前就失败的提问 (额度用完等).

不设条数上限: 读取永远是按页取 (见 list_page), 存多少条取一页都一样快.
"""

from datetime import datetime

from app.core.db import Database, MongoDoc, parse_object_id
from app.core.soft_delete import ALIVE, deleted_fields, ensure_ttl_index
from app.modules.ask.schemas import AskHistoryItem, AskHistoryStatus
from app.modules.documents.schemas import AnswerSource
from app.modules.settings.api import Source

COLLECTION = "ask_history"


def _to_model(doc: MongoDoc) -> AskHistoryItem:
    return AskHistoryItem(
        id=str(doc["_id"]),
        question=doc["question"],
        answer=doc["answer"],
        status=doc["status"],
        model=doc["model"],
        created_at=doc["created_at"],
        sources=[AnswerSource(**src) for src in doc["sources"]],
    )


async def record(
    db: Database,
    *,
    owner_id: str,
    kb_id: str,
    question: str,
    answer: str,
    status: AskHistoryStatus,
    source: Source,
    model: str,
    usage_id: str | None,
    now: datetime,
    sources: list[AnswerSource] | None = None,
    conversation: MongoDoc | None = None,
) -> None:
    """conversation: 多轮对话的信息 (见 ask/services/conversation.py): id、这一问改写后的问题、到这一问为止的摘要."""
    await db[COLLECTION].insert_one(
        {
            "owner_id": owner_id,
            "kb_id": kb_id,
            "question": question,
            "answer": answer,
            "status": status,
            "source": source,
            "model": model,
            # 用户中途停止时没有 Completion, 也就没有用量记录: null
            "usage_id": usage_id,
            # 引用的来源: 存文件名的快照, 文档以后改名 / 删除, 历史里照样知道当时引用的是哪份.
            # deleted 不存: 它是 "现在" 的状态, 读的时候再判断 (ask/services/history.py 的 list_history)
            "sources": [src.model_dump(exclude={"deleted"}) for src in sources or []],
            "created_at": now,
            "deleted": False,
            **(conversation or {}),
        }
    )


async def list_page(
    db: Database, owner_id: str, kb_id: str, *, before: str | None, limit: int
) -> tuple[list[AskHistoryItem], int]:
    """最新的一页 (按时间倒序); before 是上一页最早那条的 id, 取比它更早的.

    为什么用 "游标" (before=<id>) 而不是 skip / offset:
      skip=200 时 Mongo 要先数过前 200 条再丢掉, 越往后翻越慢;
      并且翻页期间又问了新问题, offset 会整体错位, 同一条出现两次.
      按 _id 往前找, 走索引直接定位, 新插入的记录也不影响已经翻过的部分.
    ObjectId 的前 4 个字节是创建时间, 按 _id 排序就是按插入时间排序.

    返回 (这一页, 总条数): 前端用总条数判断 "上面还有没有".
    """
    query: MongoDoc = {"kb_id": kb_id, "owner_id": owner_id, **ALIVE}
    total = await db[COLLECTION].count_documents(query)
    if before is not None:
        oid = parse_object_id(before)
        if oid is None:
            return [], total
        query = {**query, "_id": {"$lt": oid}}
    cursor = db[COLLECTION].find(query).sort("_id", -1).limit(limit)
    return [_to_model(d) async for d in cursor], total


async def conversation_turns(
    db: Database, owner_id: str, kb_id: str, conversation_id: str, limit: int = 50
) -> list[MongoDoc]:
    """一个会话的全部轮次 (旧的在前), 最多 limit 轮. 摘要记在每一轮上, 最新一轮的就是现在的摘要."""
    cursor = (
        db[COLLECTION]
        .find(
            {"kb_id": kb_id, "owner_id": owner_id, "conversation_id": conversation_id, **ALIVE},
            {"question": 1, "answer": 1, "summary": 1, "summary_upto": 1},
        )
        .sort("_id", -1)
        .limit(limit)
    )
    rows = [d async for d in cursor]
    return rows[::-1]


async def recent_questions(
    db: Database, owner_id: str, kb_id: str, limit: int
) -> tuple[list[str], int]:
    """学习报告用: 最近问的几个问题 (新的在前) + 一共问过几个."""
    query: MongoDoc = {"kb_id": kb_id, "owner_id": owner_id, **ALIVE}
    total = await db[COLLECTION].count_documents(query)
    cursor = db[COLLECTION].find(query, {"question": 1}).sort("_id", -1).limit(limit)
    return [d["question"] async for d in cursor], total


async def questions_since(db: Database, owner_id: str, after: datetime, limit: int = 30) -> list[MongoDoc]:
    """一个人在 after 之后问过的问题, 新的在前 (记忆的后台整理用: 看出在做什么、关心什么)."""
    cursor = (
        db[COLLECTION]
        .find(
            {"owner_id": owner_id, "created_at": {"$gt": after}, **ALIVE},
            {"_id": 0, "kb_id": 1, "question": 1, "created_at": 1},
        )
        .sort("created_at", -1)
        .limit(limit)
    )
    return await cursor.to_list(None)


async def owners_since(db: Database, after: datetime) -> list[str]:
    return [str(x) for x in await db[COLLECTION].distinct("owner_id", {"created_at": {"$gt": after}})]


async def soft_delete_by_kb(db: Database, kb_id: str) -> None:
    """删除知识库时级联: 历史跟着删 (保留期后由 TTL 清理)."""
    await db[COLLECTION].update_many({"kb_id": kb_id, **ALIVE}, {"$set": deleted_fields()})


async def ensure_indexes(db: Database) -> None:
    """列表: 等值 kb_id + owner_id + deleted, 按 _id 倒序翻页 (ESR: 等值在前, 排序在后)."""
    await ensure_ttl_index(db, COLLECTION)
    await db[COLLECTION].create_index([("kb_id", 1), ("owner_id", 1), ("deleted", 1), ("_id", -1)])
    # 多轮对话: 取一个会话的轮次 (稀疏: 没有会话 id 的旧记录不进这个索引)
    await db[COLLECTION].create_index(
        [("conversation_id", 1), ("_id", -1)], sparse=True, name="conversation_turns"
    )
