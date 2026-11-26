"""任务队列: 用一个 Mongo 集合当队列.

为什么不直接上 Celery / Redis? 因为它们把这一层的所有难点都藏起来了,
而这些难点恰恰是会被问的: 怎么保证一个任务不被两个 worker 同时领走?
worker 跑到一半挂了怎么办? 失败了重试几次, 隔多久? 重复提交怎么不重复执行?

状态机 (任务视角):

             claim                  handler 成功
   queued ──────────▶ running ──────────────────▶ succeeded
     ▲                   │
     │  可重试的失败       │ 不可重试的失败 / 次数用完
     └───────────────────┤
       (run_after 退避)   ▼
                       failed ── 用户点 "重试" ──▶ queued

   running 且 lease_until 已过期 ──▶ 视为 worker 死了, 可以被重新 claim

三个关键机制, 每个都对应一个函数:
  enqueue   幂等入队: (kind, doc_id) 唯一, 重复入队是空操作
  claim     原子领取: find_one_and_update 一步完成 "找 + 改", 两个 worker 不可能领到同一个
  _finish   带围栏的收尾: 只有 "当前这次领取" 能改结果, 过期 worker 的迟到写入被丢弃
"""

from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Literal, get_args

from bson import ObjectId
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

from app.core.db import Database, MongoDoc
from app.core.soft_delete import ALIVE, deleted_fields, ensure_ttl_index

COLLECTION = "jobs"

# 任务类型. 一个文档每种类型最多一张任务单 (唯一索引 (kind, doc_id))
#   index_document  上传后的索引: 解析 → 切分 → 存块 → 算向量 (documents/index/services/indexing.py)
JobKind = Literal["index_document"]
INDEX_JOB: JobKind = "index_document"
# claim 只领这些类型: 库里如果还留着已经下线的类型 (比如以前补向量用的 embed_document), 不会被领走.
# 否则 worker 找不到它的处理函数, 会走放弃的分支, 把一份好好的文档标成 failed
KNOWN_KINDS: list[str] = list(get_args(JobKind))


@dataclass(frozen=True)
class Job:
    """worker 领到手的任务快照.

    attempts 兼任**围栏令牌** (fencing token): 每次 claim 都 +1,
    所以 "第 3 次领取" 和 "第 4 次领取" 在数据库里是可区分的.
    """

    id: str
    kind: JobKind
    doc_id: str
    owner_id: str
    attempts: int
    max_attempts: int


def _to_job(doc: MongoDoc) -> Job:
    return Job(
        id=str(doc["_id"]),
        kind=doc["kind"],
        doc_id=doc["doc_id"],
        owner_id=doc["owner_id"],
        attempts=doc["attempts"],
        max_attempts=doc["max_attempts"],
    )

# 机制一: 幂等入队
async def enqueue(
    db: Database, kind: JobKind, doc_id: str, owner_id: str, *, max_attempts: int = 3
) -> None:
    """幂等入队.

    upsert + $setOnInsert: 记录不存在就插入, 已存在就**什么都不改**.
    所以同一个文档入队 N 次, 数据库里永远只有一个任务, 也不会把一个正在跑的任务重置回 queued.

    为什么还要 catch DuplicateKeyError? 两个请求同时 upsert 时, 可能都判断 "不存在"
    然后都去插入 - 唯一索引会挡住第二个, 这时第二个请求的意图 (入队) 其实已经达成了.
    """
    now = datetime.now(UTC)
    try:
        await db[COLLECTION].update_one(
            # 唯一索引(kind, doc_id) 
            {"kind": kind, "doc_id": doc_id},
            {
                # 只在新建时写这些字段; 如果已经存在, 什么都不改
                # 所以不会把一张正在执行 (running) 的单重置回 queued
                "$setOnInsert": { 
                    "owner_id": owner_id,
                    "status": "queued",
                    "attempts": 0,
                    "max_attempts": max_attempts,
                    "run_after": now,
                    "lease_until": None,
                    "last_error": None,
                    "created_at": now,
                    "updated_at": now,
                    "deleted": False,
                }
            },
            # 按 (kind, doc_id) 查找, 找不到就新建一张, 找到了就什么都不改
            upsert=True,
        )
    except DuplicateKeyError:
        # 两个请求同时 upsert, 可能都判断 "不存在" 然后都去插入
        # 唯一索引会挡住第二个, 而第二个请求的目的 (让这个文档有一张任务单) 其实已经达成了, 所以直接忽略这个错误
        pass


# 机制二: 原子领取 (claim)
# claim - 「认领」。在本项目里，它指 worker 从任务队列里领走一个任务，并标明这个任务现在归我
# 它一步做完三件事：
# 1. 找一个可以领的任务，满足下面任意一条：
#    - 状态是 queued（排队中），而且已经到了可以执行的时间（run_after 不晚于现在。重试的任务要等退避时间过去才能领）；
#    - 状态是 running，但租约已经过期（之前领走它的 worker 可能崩了）。
# 2. 标成「我在做」：状态改为 running，写上自己的 worker_id，写租约到期时间（现在 + 60 秒），attempts 加 1。
# 3. 把这条任务交给 worker：返回更新后的任务；没找到就返回 None。
async def claim(db: Database, worker_id: str, lease: timedelta, now: datetime) -> Job | None:
    """原子地领一个任务.

    find_one_and_update 把 "找到" 和 "改成 running" 一步做完, 两个 worker 不会领到同一个.
    (拆成先 find 再 update, 两步之间别人也能 find 到它: check-then-act 竞态)

    租约 (lease): 领走时写一个 lease_until. worker 正常结束会清掉它;
    worker 崩了它就会过期, 第二个 $or 分支就能把这个任务重新领走.
    不用租约的话, 一个 worker 崩溃就会让任务永远卡在 running.
    """
    doc = await db[COLLECTION].find_one_and_update(
        {
            "$or": [
                {"status": "queued", "run_after": {"$lte": now}},
                # 机制三: 租约 (lease_until)
                # lease_until（租约）就是防 worker 崩溃的：
                # - 正常情况下，处理期间会定期续租（_run_with_heartbeat 里的心跳）
                # - worker 崩了就没人续租，租约过期后，这个任务会被别的 worker（或者重启后的自己）重新领走，不会永远卡在 running
                {"status": "running", "lease_until": {"$lt": now}},
            ],
            # 文档被删除后, 它的任务也被软删除: 不再领取
            **ALIVE,
            "kind": {"$in": KNOWN_KINDS},
        },
        {
            "$set": {
                "status": "running",
                "worker_id": worker_id,
                "lease_until": now + lease,
                "updated_at": now,
            },
            "$inc": {"attempts": 1},
        },
        sort=[("run_after", 1)],
        return_document=ReturnDocument.AFTER,
    )
    return _to_job(doc) if doc else None


# 机制四: 围栏 (_finish)
# 「围栏」是指：如果这个 worker 卡太久、租约已经过期、任务被别人领走了，它最后的写入会被拒绝，不会覆盖别人的结果。
async def _finish(db: Database, job: Job, fields: MongoDoc) -> bool:
    """带围栏的状态更新. 返回 False 表示这次领取已经失效, 写入被丢弃.

    场景: worker A 领到任务, 卡住超过租约 → worker B 重新领走 (attempts 变成 2)
    → A 终于醒过来想写 "成功". 条件里的 attempts=1 不再匹配, A 的写入落空.
    没有这道围栏, A 可能把 B 正在处理的任务标成成功, 或者把 B 的结果覆盖掉.
    """
    result = await db[COLLECTION].update_one(
        {"_id": ObjectId(job.id), "status": "running", "attempts": job.attempts},
        {"$set": {**fields, "lease_until": None, "updated_at": datetime.now(UTC)}},
    )
    return result.modified_count == 1

# 三个结单函数都是通过 _finish 来写的, 所以都受这道围栏保护

async def mark_succeeded(db: Database, job: Job) -> bool:
    return await _finish(db, job, {"status": "succeeded", "last_error": None})


async def mark_failed(db: Database, job: Job, error: str) -> bool:
    return await _finish(db, job, {"status": "failed", "last_error": error})


async def schedule_retry(db: Database, job: Job, error: str, run_after: datetime) -> bool:
    return await _finish(
        db, job, {"status": "queued", "last_error": error, "run_after": run_after}
    )

async def renew_lease(db: Database, job: Job, lease: timedelta) -> bool:
    """续租 (心跳): 任务还在跑, 把 lease_until 往后推. 返回 False 表示租约已经丢了.

    租约要短: worker 崩了以后, 任务最多卡一个租约的时间就能被别人接手.
    但任务本身可能很长 (大文档被限流, 要等几十分钟). 两者的矛盾靠续租解决:
    租约 60 秒, 活着的 worker 每 20 秒续一次 - 活着就一直续上, 死了 60 秒内就过期.
    条件和 _finish 一样带围栏: 已经被别人领走的任务, 续租会落空.
    """
    now = datetime.now(UTC)
    result = await db[COLLECTION].update_one(
        {"_id": ObjectId(job.id), "status": "running", "attempts": job.attempts},
        {"$set": {"lease_until": now + lease, "updated_at": now}},
    )
    return result.modified_count == 1


async def requeue_failed(db: Database, kind: JobKind, doc_id: str) -> bool:
    """人工重试: 只允许从 failed 回到 queued, 并重置次数attempts为0.

    条件里写死 status=failed - 对一个 queued / running 的任务点重试是空操作,
    不会出现 "用户狂点重试, 一个任务被并发执行三次".
    带上 kind: 一个文档每种类型各有一张单, 只重排指定类型的那张.
    """
    now = datetime.now(UTC)
    result = await db[COLLECTION].update_one(
        {"kind": kind, "doc_id": doc_id, "status": "failed"},
        {
            "$set": {
                "status": "queued",
                "attempts": 0,
                "run_after": now,
                "last_error": None,
                "updated_at": now,
            }
        },
    )
    return result.modified_count == 1


async def soft_delete_by_docs(db: Database, doc_ids: list[str]) -> None:
    """文档被删除时, 把它的任务一起软删除: worker 不会再领, 到期由 TTL 清掉."""
    if doc_ids:
        await db[COLLECTION].update_many(
            # 只标记还没标记过的: 已删除任务保持原来的 deleted_at, 保留期不会被重置
            {"doc_id": {"$in": doc_ids}, **ALIVE}, {"$set": deleted_fields()}
        )


async def get_by_doc(db: Database, doc_id: str, kind: JobKind = INDEX_JOB) -> MongoDoc | None:
    """测试用: 查某个文档的某张任务单的原始记录."""
    return await db[COLLECTION].find_one({"kind": kind, "doc_id": doc_id})


async def ensure_indexes(db: Database) -> None:
    """三个索引: 一个保证幂等, 两个服务 claim 的 $or 的两个分支.

    $or 的每个分支可以各自选索引, 所以给两个分支各配一个,
    claim 就不用扫整个 jobs 集合 (任务表只增不删, 迟早会很大).
    """
    await db[COLLECTION].create_index([("kind", 1), ("doc_id", 1)], unique=True)
    await db[COLLECTION].create_index([("status", 1), ("run_after", 1)])
    await db[COLLECTION].create_index([("status", 1), ("lease_until", 1)])
    await ensure_ttl_index(db, COLLECTION)

