"""知识库的数据访问层。

为什么要单独一层 repository，而不是在路由里直接写 db 操作？
  1. 路由负责 HTTP（状态码、校验、序列化），repository 负责持久化，职责不混
  2. Mongo 的 _id 是 ObjectId，不是字符串 —— 这个转换细节不该泄露到路由和前端
  3. 换存储引擎时只改这一层


"""

from datetime import UTC, datetime

from app.db import Database, MongoDoc, parse_object_id
from app.models import KnowledgeBase, KnowledgeBaseCreate

COLLECTION = "knowledge_bases"


def _to_model(doc: MongoDoc) -> KnowledgeBase:
    """把 Mongo 文档转成 Pydantic 模型。

    注意 _id → id 的转换：Mongo 用 ObjectId，JSON 用字符串。
    这个边界如果不收口，前端迟早会收到 {"$oid": "..."} 这种东西。
    """
    return KnowledgeBase(
        id=str(doc["_id"]),
        owner_id=doc["owner_id"],
        name=doc["name"],
        description=doc.get("description", ""),
        document_count=doc.get("document_count", 0),
        created_at=doc["created_at"],
    )


async def create(
    db: Database, owner_id: str, payload: KnowledgeBaseCreate
) -> KnowledgeBase:
    """创建一个知识库，返回完整实体。"""
    doc: MongoDoc = {
        "owner_id": owner_id,
        "name": payload.name,
        "description": payload.description,
        "document_count": 0,
        # 用 now(UTC) 而不是 utcnow()：后者返回的是「数值上是 UTC 但 tzinfo 为 None」
        # 的 naive 时间，和带时区的时间一比较就抛 TypeError，序列化出去也没有 Z 后缀。
        "created_at": datetime.now(UTC),
    }
    # insert_one 会**原地修改** doc，给它塞一个 _id 字段。
    # 知道这个副作用就省掉了一次回查数据库。
    await db[COLLECTION].insert_one(doc)
    return _to_model(doc)


async def list_by_owner(db: Database, owner_id: str) -> list[KnowledgeBase]:
    """列出某个用户的全部知识库，最新的在前。

    两个容易踩的点：

    1. 过滤条件必须带 owner_id。漏了不会报错 —— 接口会安静地返回所有人的数据。
       这是最常见的越权漏洞，也是 test_users_cannot_see_each_others_data 在守的东西。

    2. 排序为什么要加第二个字段 _id？
       因为 MongoDB 的日期类型只有**毫秒**精度，而 datetime.now(UTC) 是微秒精度 ——
       写进去会被截断。连续三次插入很可能落在同一毫秒里，这时只按 created_at 排序
       结果是不确定的，测试会偶发失败（最难查的那种 bug）。
       ObjectId 本身是单调递增的，拿它当并列时的决胜字段正好。
    """
    cursor = db[COLLECTION].find({"owner_id": owner_id}).sort(
        [("created_at", -1), ("_id", -1)]
    )
    return [_to_model(doc) async for doc in cursor]


async def get(db: Database, owner_id: str, kb_id: str) -> KnowledgeBase | None:
    """按 id 取一个知识库。**查询条件同时带 _id 和 owner_id**。

    只按 _id 查，再在代码里比较 owner_id，也能做隔离 —— 但那样每个调用方都得记得比较。
    把 owner_id 写进查询条件，「别人的知识库」和「不存在的知识库」在这里就是同一个结果：None。
    """
    oid = parse_object_id(kb_id)
    if oid is None:
        return None
    doc = await db[COLLECTION].find_one({"_id": oid, "owner_id": owner_id})
    return _to_model(doc) if doc else None


async def increment_document_count(db: Database, kb_id: str, delta: int = 1) -> None:
    """反范式计数器。

    document_count 本可以每次 count_documents 现算，但列表页每个知识库都要显示它，
    N 个知识库就是 N 次 count。存一份冗余计数，读变成零成本，代价是写的时候要同步维护。
    用 $inc 而不是「读出来 +1 再写回」：$inc 在服务端原子执行，两个并发上传不会互相覆盖。
    """
    oid = parse_object_id(kb_id)
    if oid is not None:
        await db[COLLECTION].update_one({"_id": oid}, {"$inc": {"document_count": delta}})


async def ensure_indexes(db: Database) -> None:
    """建索引。启动时跑，幂等。

    复合索引的字段顺序不是随便排的 —— D2 会用 explain() 看它到底起没起作用。
    这里的 (owner_id, created_at, _id) 正好覆盖了 list_by_owner 的「过滤 + 排序」。
    """
    await db[COLLECTION].create_index(
        [("owner_id", 1), ("created_at", -1), ("_id", -1)]
    )
