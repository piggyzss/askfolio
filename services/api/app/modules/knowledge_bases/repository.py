"""知识库的数据访问层.

为什么要单独一层 repository, 而不是在路由里直接写 db 操作?
  1. 路由负责 HTTP (状态码, 校验, 序列化), repository 负责持久化, 职责不混
  2. Mongo 的 _id 是 ObjectId, 不是字符串 - 这个转换细节不该泄露到路由和前端
  3. 换存储引擎时只改这一层


"""

from datetime import UTC, datetime

from pymongo import ReturnDocument

from app.core.db import Database, MongoDoc, parse_object_id
from app.core.soft_delete import ALIVE, deleted_fields, ensure_ttl_index
from app.modules.knowledge_bases.schemas import (
    KnowledgeBase,
    KnowledgeBaseCreate,
    KnowledgeBaseUpdate,
)

COLLECTION = "knowledge_bases"


def _to_model(doc: MongoDoc) -> KnowledgeBase:
    """把 Mongo 文档转成 Pydantic 模型.

    注意 _id → id 的转换: Mongo 用 ObjectId, JSON 用字符串.
    这个边界如果不收口, 前端迟早会收到 {"$oid": "..."} 这种东西.
    """
    return KnowledgeBase(
        id=str(doc["_id"]),
        owner_id=doc["owner_id"],
        name=doc["name"],
        description=doc.get("description", ""),
        visibility=doc["visibility"],
        purpose=doc.get("purpose"),
        document_count=doc.get("document_count", 0),
        created_at=doc["created_at"],
    )


async def create(
    db: Database, owner_id: str, payload: KnowledgeBaseCreate
) -> KnowledgeBase:
    """创建一个知识库, 返回完整实体."""
    doc: MongoDoc = {
        "owner_id": owner_id,
        "name": payload.name,
        "description": payload.description,
        "visibility": payload.visibility,
        "purpose": payload.purpose,
        "deleted": False,
        "document_count": 0,
        # 用 now(UTC) 而不是 utcnow(): 后者返回的是 "数值上是 UTC 但 tzinfo 为 None"
        # 的 naive 时间, 和带时区的时间一比较就抛 TypeError, 序列化出去也没有 Z 后缀.
        "created_at": datetime.now(UTC),
    }
    # insert_one 会**原地修改** doc, 给它塞一个 _id 字段.
    # 知道这个副作用就省掉了一次回查数据库.
    await db[COLLECTION].insert_one(doc)
    return _to_model(doc)


async def list_by_owner(db: Database, owner_id: str) -> list[KnowledgeBase]:
    """列出某个用户的全部知识库, 最新的在前.

    两个容易踩的点:

    1. 过滤条件必须带 owner_id. 漏了不会报错 - 接口会安静地返回所有人的数据.
       这是最常见的越权漏洞, 也是 test_users_cannot_see_each_others_data 在守的东西.

    2. 排序为什么要加第二个字段 _id?
       因为 MongoDB 的日期类型只有**毫秒**精度, 而 datetime.now(UTC) 是微秒精度 -
       写进去会被截断. 连续三次插入很可能落在同一毫秒里, 这时只按 created_at 排序
       结果是不确定的, 测试会偶发失败 (最难查的那种 bug).
       ObjectId 本身是单调递增的, 拿它当并列时的决胜字段正好.
    """
    cursor = db[COLLECTION].find({"owner_id": owner_id, **ALIVE}).sort(
        [("created_at", -1), ("_id", -1)]
    )
    return [_to_model(doc) async for doc in cursor]


async def list_public(db: Database, viewer_id: str, limit: int = 30) -> list[KnowledgeBase]:
    """首页 "公开知识库" 列表: 别人公开的知识库. 自己的不在这里 (已经在 "你的知识库" 里了)."""
    cursor = (
        db[COLLECTION]
        .find({"visibility": "public", "owner_id": {"$ne": viewer_id}, **ALIVE})
        .sort([("created_at", -1), ("_id", -1)])
        .limit(limit)
    )
    return [_to_model(doc) async for doc in cursor]


# - 按 id 取一个知识库: 读和写是两个不同的函数 -
#
# 接入 "公开" 之后, 一条规则拆成了两条:
#   读 (看知识库, 看文档列表): 主人, 或者知识库是 public
#   写 (上传, 删除, 重试, 提问, 改设置): 只有主人
# 每个调用方必须明确选一个. 这是最容易出安全漏洞的地方:
# 删除接口要是误用了 get_readable, 别人就能删掉你公开的知识库.
# tests/test_visibility.py 按 "主人 / 其他用户" 逐个接口检查.
#
# 两个函数都把权限条件写进查询本身: "别人的私有知识库" 和 "不存在" 在这里是同一个结果 None,
# 调用方统一返回 404, 不泄露 "这个 id 存在".


async def get_readable(
    db: Database, viewer_id: str, kb_id: str, *, readers: bool = True
) -> KnowledgeBase | None:
    oid = parse_object_id(kb_id)
    if oid is None:
        return None
    # 读者 (readers): 通过分享链接加入的人 (share_token / readers 见下面「分享链接」).
    # readers=False: 分享链接关着, 读者不算 (数据留着, 打开后照旧)
    who: list[dict[str, object]] = [{"owner_id": viewer_id}, {"visibility": "public"}]
    if readers:
        who.append({"readers": viewer_id})
    doc = await db[COLLECTION].find_one({"_id": oid, "$or": who, **ALIVE})
    return _to_model(doc) if doc else None


# - 分享链接 (docs/ideas/account/share-link.md) -
#
# 存在知识库自己的记录上, 不另建集合:
#   share_token  分享链接里的那串随机字符; 没有 = 没在分享
#   readers      通过链接加入的人 (用户 id 数组): 他们能读 (get_readable), 不能写
# 停止分享 = 清掉 token 和 readers: 链接作废, 已经加入的人也看不到了.


async def list_shared_with(db: Database, user_id: str) -> list[KnowledgeBase]:
    """别人分享给我的 (我是读者的), 最新的在前."""
    cursor = db[COLLECTION].find({"readers": user_id, **ALIVE}).sort(
        [("created_at", -1), ("_id", -1)]
    )
    return [_to_model(doc) async for doc in cursor]


async def get_share(db: Database, owner_id: str, kb_id: str) -> tuple[str | None, int] | None:
    oid = parse_object_id(kb_id)
    if oid is None:
        return None
    doc = await db[COLLECTION].find_one(
        {"_id": oid, "owner_id": owner_id, **ALIVE}, {"share_token": 1, "readers": 1}
    )
    if doc is None:
        return None
    return doc.get("share_token"), len(doc.get("readers", []))


async def set_share_token(db: Database, owner_id: str, kb_id: str, token: str) -> bool:
    oid = parse_object_id(kb_id)
    if oid is None:
        return False
    result = await db[COLLECTION].update_one(
        {"_id": oid, "owner_id": owner_id, **ALIVE}, {"$set": {"share_token": token}}
    )
    return result.matched_count == 1


async def stop_sharing(db: Database, owner_id: str, kb_id: str) -> bool:
    oid = parse_object_id(kb_id)
    if oid is None:
        return False
    result = await db[COLLECTION].update_one(
        {"_id": oid, "owner_id": owner_id, **ALIVE},
        {"$unset": {"share_token": ""}, "$set": {"readers": []}},
    )
    return result.matched_count == 1


async def join(db: Database, token: str, user_id: str) -> KnowledgeBase | None:
    """拿着链接加入: 成为读者 (加过的不重复加). 主人自己点自己的链接: 什么都不变, 照样返回."""
    doc = await db[COLLECTION].find_one({"share_token": token, **ALIVE})
    if doc is None:
        return None
    if doc["owner_id"] != user_id:
        doc = await db[COLLECTION].find_one_and_update(
            {"_id": doc["_id"], "share_token": token, **ALIVE},
            {"$addToSet": {"readers": user_id}},
            return_document=ReturnDocument.AFTER,
        )
    return _to_model(doc) if doc else None


async def leave(db: Database, user_id: str, kb_id: str) -> None:
    oid = parse_object_id(kb_id)
    if oid is not None:
        await db[COLLECTION].update_one({"_id": oid}, {"$pull": {"readers": user_id}})


async def leave_all(db: Database, user_id: str) -> None:
    """注销账号时: 从所有别人的知识库的读者名单里去掉这个人."""
    await db[COLLECTION].update_many({"readers": user_id}, {"$pull": {"readers": user_id}})


async def get_owned(db: Database, owner_id: str, kb_id: str) -> KnowledgeBase | None:
    oid = parse_object_id(kb_id)
    if oid is None:
        return None
    doc = await db[COLLECTION].find_one({"_id": oid, "owner_id": owner_id, **ALIVE})
    return _to_model(doc) if doc else None


async def update(
    db: Database, owner_id: str, kb_id: str, payload: KnowledgeBaseUpdate
) -> KnowledgeBase | None:
    """只改请求里传了的字段 (exclude_none). 条件里带 owner_id: 只有主人能改."""
    oid = parse_object_id(kb_id)
    if oid is None:
        return None
    fields = payload.model_dump(exclude_none=True)
    query = {"_id": oid, "owner_id": owner_id, **ALIVE}
    if not fields:  # 什么都没传: 不写库, 直接返回当前状态
        return await get_owned(db, owner_id, kb_id)
    doc = await db[COLLECTION].find_one_and_update(
        query, {"$set": fields}, return_document=ReturnDocument.AFTER
    )
    return _to_model(doc) if doc else None


async def soft_delete(db: Database, owner_id: str, kb_id: str) -> bool:
    """软删除知识库本身. 返回是否真的删到了 (不存在 / 不是你的 / 已删除 → False)."""
    oid = parse_object_id(kb_id)
    if oid is None:
        return False
    result = await db[COLLECTION].update_one(
        {"_id": oid, "owner_id": owner_id, **ALIVE}, {"$set": deleted_fields()}
    )
    return result.modified_count == 1


async def increment_document_count(db: Database, kb_id: str, delta: int = 1) -> None:
    """反范式计数器.

    document_count 本可以每次 count_documents 现算, 但列表页每个知识库都要显示它,
    N 个知识库就是 N 次 count. 存一份冗余计数, 读变成零成本, 代价是写的时候要同步维护.
    用 $inc 而不是 "读出来 +1 再写回": $inc 在服务端原子执行, 两个并发上传不会互相覆盖.
    """
    oid = parse_object_id(kb_id)
    if oid is not None:
        await db[COLLECTION].update_one({"_id": oid}, {"$inc": {"document_count": delta}})


async def ensure_indexes(db: Database) -> None:
    """建索引. 启动时跑, 幂等.

    复合索引的字段顺序遵循 ESR (等值 → 排序):
      (owner_id, deleted, created_at, _id)    ← "你的知识库": 等值 owner_id + deleted, 再排序
      (visibility, deleted, created_at, _id)  ← "公开知识库": 等值 visibility + deleted, 再排序
    owner_id 的 $ne 是范围条件, 放不进等值前缀; 公开列表本来就不大, 影响很小.
    """
    await db[COLLECTION].create_index(
        [("owner_id", 1), ("deleted", 1), ("created_at", -1), ("_id", -1)]
    )
    await db[COLLECTION].create_index(
        [("visibility", 1), ("deleted", 1), ("created_at", -1), ("_id", -1)]
    )
    # 分享链接: 按 token 找知识库 (加入时); 按读者找 (「分享给我的」, 注销时清名单)
    await db[COLLECTION].create_index("share_token", unique=True, sparse=True)
    await db[COLLECTION].create_index("readers")
    await ensure_ttl_index(db, COLLECTION)
