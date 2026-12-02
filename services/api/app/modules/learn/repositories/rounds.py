"""学习的每一轮: 谁的, 哪个知识库, 用了哪些文档, 用谁的 key, 正在等哪一步.

    { _id: "3f9c…" (= LangGraph 的 thread_id), owner_id, kb_id,
      scope: { level, document_id?, section_id? },  ← 练的是什么 (Continue 要知道是哪一节)
      doc_ids: ["…"],                     ← 这一轮的原文出自哪些文档 (删文档时一起清掉这一轮)
      recorded: 3,                        ← 已经有几条作答写进了 learn_answers (每交一题补写新的)
      llm_source: "platform" | "user",
      llm_calls: 7,                       ← 这一轮调了几次模型 (每轮有上限, 防止反复失败白调)
      mode: "fixed" | "adaptive",         ← 自适应的一轮 (adaptive-tutor.md); 老的轮次没有 = fixed
      locale: "en" | "zh",                ← 自适应的一轮练完自动生成新报告, 点评用这个语言写
      status: "in_progress" | "finished",
      waiting: "3" | "3f" | "3t" | "prep" | "busy" | null,
      busy_until: …,                      ← waiting 是 busy 时: 这次认领到什么时候过期
      retry_at: …,                        ← waiting 是 prep 时: 上次后台准备失败了, 这之后才再试
      rest: [题目, …],                    ← 固定的一轮: 开局之后在后台写好的其余题目 (第 3 题起), 轮到时取进存档
      created_at, updated_at }

一轮的完整状态 (题目, 作答记录) 在存档器里 (app/modules/learn/graph/checkpoint.py), 这里只是一张 "索引卡":
  - 权限: 存档器按 thread_id 存取, 不知道是谁的. 每个请求先在这里确认 "这一轮是你的"
  - 用谁的 key: 开一轮时选定 (扣一次额度), 后面的批改, 追问接着用同一方的, 不再扣
  - 防重复提交: waiting 是正在等的那一步 ("3" = 第 3 题, "3f" = 第 3 题的追问,
    "3t" = 第 3 题之前的讲解卡; "prep" = 自适应的一轮里, 下一步要在后台准备, 还没人在准备).
    交答案时带条件地把它改成 "busy" (认领), 只有一个请求能认领成功, 见 claim.
    认领带过期时间: 进程在处理中途重启了, 过期后可以重新认领, 这一轮不会永远卡在 busy
  - 30 天没动自动删掉 (和存档的过期时间一样, TTL 索引)
"""

from collections.abc import Sequence
from datetime import datetime, timedelta

from app.core.db import Database, MongoDoc
from app.modules.learn.graph.checkpoint import CHECKPOINTS, TTL_SECONDS, WRITES

COLLECTION = "learn_rounds"
BUSY = "busy"
# 认领一步之后多久没完成就算过期: 一步最慢是出追问 + 批改, 两次模型调用, 留足余量
CLAIM_SECONDS = 120
PREP = "prep"
RETRY_SECONDS = 5  # 后台准备下一步失败后, 隔多久才再试 (前端在轮询: 不能一失败马上又调模型)


def step_key(index: int, follow_up: bool, lesson: bool = False) -> str:
    if lesson:
        return f"{index}t"
    return f"{index}f" if follow_up else str(index)


async def create(
    db: Database,
    round_id: str,
    *,
    owner_id: str,
    kb_id: str,
    scope: MongoDoc,
    doc_ids: Sequence[str],
    llm_source: str,
    llm_calls: int,
    waiting: str | None,
    now: datetime,
    mode: str = "fixed",
    locale: str = "en",
    total: int = 10,
) -> None:
    await db[COLLECTION].insert_one(
        {
            "_id": round_id,
            "owner_id": owner_id,
            "kb_id": kb_id,
            "scope": scope,
            "doc_ids": sorted(set(doc_ids)),
            "recorded": 0,
            "total": total,  # 一共几道题 (首页 Continue 的「第 3 / 10 题」)
            "llm_source": llm_source,
            "llm_calls": llm_calls,
            "mode": mode,
            "locale": locale,
            "status": "in_progress",
            "waiting": waiting,
            "created_at": now,
            "updated_at": now,
        }
    )


async def get_owned(db: Database, owner_id: str, round_id: str) -> MongoDoc | None:
    """只有主人能看: 别人的和不存在的一样 (都是 404)."""
    return await db[COLLECTION].find_one({"_id": round_id, "owner_id": owner_id})


async def set_rest(db: Database, round_id: str, questions: Sequence[MongoDoc]) -> None:
    """后台写好的其余题目 (rounds/services/rest.py). 写在索引卡上, 别的实例处理下一次交答案时也取得到."""
    await db[COLLECTION].update_one({"_id": round_id}, {"$set": {"rest": list(questions)}})


async def get_rest(db: Database, round_id: str) -> list[MongoDoc] | None:
    doc = await db[COLLECTION].find_one({"_id": round_id}, {"rest": 1})
    return doc.get("rest") if doc else None


async def claim(db: Database, owner_id: str, round_id: str, step: str, now: datetime) -> bool:
    """认领这一步的作答: 正在等的就是这一步, 或者上一次认领已经过期, 才成功; 然后标成 busy.

    条件和修改在一个原子操作里: 同一道题连点两下, 两个请求只有一个能认领成功,
    不会把图恢复两次 (第二个答案会被当成下一题的).
    认领过期时 waiting 不知道该是哪一步: 由调用方对照存档再确认一次 (services/learn._resume).
    """
    result = await db[COLLECTION].update_one(
        {
            "_id": round_id,
            "owner_id": owner_id,
            "$or": [{"waiting": step}, {"waiting": BUSY, "busy_until": {"$lt": now}}],
        },
        {
            "$set": {
                "waiting": BUSY,
                "busy_until": now + timedelta(seconds=CLAIM_SECONDS),
                "updated_at": now,
            }
        },
    )
    return result.modified_count == 1


async def claim_prepare(db: Database, round_id: str, now: datetime) -> bool:
    """认领 "在后台准备下一步": 正在等后台准备 (prep, 而且过了重试时间), 或者上一次认领已经过期.
    和 claim 一样是一个原子操作: 同时来的几次读状态, 只有一个会启动后台准备."""
    result = await db[COLLECTION].update_one(
        {
            "_id": round_id,
            "$or": [
                {"waiting": PREP, "retry_at": {"$exists": False}},
                {"waiting": PREP, "retry_at": {"$lt": now}},
                {"waiting": BUSY, "busy_until": {"$lt": now}},
            ],
        },
        {
            "$set": {
                "waiting": BUSY,
                "busy_until": now + timedelta(seconds=CLAIM_SECONDS),
                "updated_at": now,
            },
            "$unset": {"retry_at": ""},
        },
    )
    return result.modified_count == 1


async def retry_prepare_later(db: Database, round_id: str, now: datetime) -> None:
    """后台准备失败: 退回 prep, RETRY_SECONDS 之后才允许再认领."""
    await db[COLLECTION].update_one(
        {"_id": round_id, "waiting": BUSY},
        {
            "$set": {"waiting": PREP, "retry_at": now + timedelta(seconds=RETRY_SECONDS)},
            "$unset": {"busy_until": ""},
        },
    )


async def release(db: Database, round_id: str, waiting: str | None) -> None:
    """认领之后没跑成功: 把 waiting 改成存档里真正停着的那一步 (调用方从存档算出来)."""
    await db[COLLECTION].update_one(
        {"_id": round_id, "waiting": BUSY},
        {"$set": {"waiting": waiting}, "$unset": {"busy_until": ""}},
    )


async def advance(db: Database, round_id: str, waiting: str | None, now: datetime) -> None:
    """图跑完了: 记下现在等的是哪一步; waiting=None 表示这一轮做完了."""
    fields: MongoDoc = {"waiting": waiting, "updated_at": now}
    if waiting is None:
        fields["status"] = "finished"
    await db[COLLECTION].update_one(
        {"_id": round_id}, {"$set": fields, "$unset": {"busy_until": ""}}
    )


async def set_recorded(db: Database, round_id: str, recorded: int) -> None:
    await db[COLLECTION].update_one({"_id": round_id}, {"$max": {"recorded": recorded}})


async def unfinished(db: Database, owner_id: str, kb_id: str) -> list[MongoDoc]:
    """这个人在这个知识库里还没做完的轮次, 最近动过的在前.
    第一个是首页的 Continue; 全部的 id 用来算章节的软状态 (最近一轮没做完 = learning)."""
    cursor = db[COLLECTION].find(
        {"owner_id": owner_id, "kb_id": kb_id, "status": "in_progress"},
        sort=[("updated_at", -1)],
    )
    return [r async for r in cursor]


async def count_call(db: Database, round_id: str) -> None:
    await db[COLLECTION].update_one({"_id": round_id}, {"$inc": {"llm_calls": 1}})


async def delete_for_docs(db: Database, doc_ids: list[str]) -> None:
    """删文档时: 用到这些文档的轮次连同存档一起删 (存档里有原文片段, 讲解, 出处)."""
    if doc_ids:
        await _delete(db, {"doc_ids": {"$in": doc_ids}})


async def delete_for_kb(db: Database, kb_id: str) -> None:
    """删知识库时: 这个知识库上的所有轮次 (所有人的) 连同存档一起删."""
    await _delete(db, {"kb_id": kb_id})


async def delete_for_user(db: Database, owner_id: str, kb_ids: list[str]) -> None:
    """注销账号时: 这个用户自己练的轮次, 加上别人在这个用户的知识库上练的轮次, 连同存档一起删."""
    await _delete(db, {"$or": [{"owner_id": owner_id}, {"kb_id": {"$in": kb_ids}}]})


async def delete_in_kb(db: Database, owner_id: str, kb_id: str) -> None:
    """这个人在这个知识库里练的轮次, 连同存档一起删 (公共知识库「移除并删除我的记录」)."""
    await _delete(db, {"owner_id": owner_id, "kb_id": kb_id})


async def _delete(db: Database, query: MongoDoc) -> None:
    ids = await db[COLLECTION].distinct("_id", query)
    if ids:
        # 存档器的两个集合按 thread_id 存: 直接删, 不用经过存档器 (删除不需要它的序列化)
        for coll in (CHECKPOINTS, WRITES):
            await db[coll].delete_many({"thread_id": {"$in": ids}})
        await db[COLLECTION].delete_many({"_id": {"$in": ids}})


async def ensure_indexes(db: Database) -> None:
    # 某人在某个知识库里的轮次, 最近的在前 (首页 "没做完的一轮")
    await db[COLLECTION].create_index(
        [("owner_id", 1), ("kb_id", 1), ("status", 1), ("updated_at", -1)]
    )
    await db[COLLECTION].create_index("doc_ids")  # 删文档时找用到它的轮次
    # 和存档一起过期: 存档没了, 索引卡留着也接不上
    await db[COLLECTION].create_index("updated_at", expireAfterSeconds=TTL_SECONDS)


async def unfinished_ids_for_owner(db: Database, owner_id: str) -> set[str]:
    """一个人所有还没做完的轮次的 id (里程碑算全部知识库的软状态时用)."""
    cursor = db[COLLECTION].find({"owner_id": owner_id, "status": "in_progress"}, {"_id": 1})
    return {str(d["_id"]) async for d in cursor}
