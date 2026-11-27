"""任务状态机的单元级测试: 直接操作 repository / worker, 不走 HTTP.

时间全部通过 now 参数注入, 没有一个 sleep - 测 "退避 10 秒后重试" 不需要真等 10 秒.
"""

import asyncio
from datetime import UTC, datetime, timedelta

from app.modules.documents.jobs import repository as job_repo
from app.modules.documents.jobs import worker
from app.modules.documents.repositories import blobs
from app.modules.documents.repositories import documents as doc_repo
from app.modules.documents.schemas import IndexStats
from bson import ObjectId
from tests.conftest import LEASE, run_worker


async def seed_job(db, max_attempts=3) -> str:
    """插一个文档 + 一个任务, 不经过上传接口."""
    doc_id = doc_repo.new_id()
    await blobs.store().save(db, doc_id, "u1", b"hi")
    await doc_repo.insert(
        db,
        doc_id,
        kb_id="kb1",
        owner_id="u1",
        filename="a.md",
        content_type="text/markdown",
        size_bytes=2,
        sha256="x",
    )
    await job_repo.enqueue(db, "index_document", doc_id, "u1", max_attempts=max_attempts)
    return doc_id


async def flaky(db, job):
    raise RuntimeError("下游超时")


async def test_enqueue_is_idempotent(db):
    doc_id = await seed_job(db)
    await job_repo.enqueue(db, "index_document", doc_id, "u1")
    await job_repo.enqueue(db, "index_document", doc_id, "u1")
    assert await db["jobs"].count_documents({}) == 1


async def test_enqueue_does_not_reset_running_job(db):
    """重复入队不能把一个正在跑的任务打回 queued - 这是 $setOnInsert 而不是 $set 的原因."""
    doc_id = await seed_job(db)
    await job_repo.claim(db, "w1", LEASE, datetime.now(UTC))
    await job_repo.enqueue(db, "index_document", doc_id, "u1")
    assert (await job_repo.get_by_doc(db, doc_id))["status"] == "running"


async def test_concurrent_claims_get_exactly_one_winner(db):
    """10 个 worker 同时抢 1 个任务, 只有一个抢到."""
    await seed_job(db)
    now = datetime.now(UTC)
    results = await asyncio.gather(
        *(job_repo.claim(db, f"w{i}", LEASE, now) for i in range(10))
    )
    assert sum(r is not None for r in results) == 1


async def test_transient_failure_backs_off_then_retries(db):
    doc_id = await seed_job(db)
    t0 = datetime.now(UTC)
    handlers = {"index_document": flaky}

    assert await run_worker(db, handlers=handlers, now=t0)
    job = await job_repo.get_by_doc(db, doc_id)
    assert job["status"] == "queued"
    assert job["attempts"] == 1
    assert "下游超时" in job["last_error"]

    # 退避期间领不到
    assert not await run_worker(db, now=t0)
    # 退避结束后能领到, 这次用正常 handler, 成功
    later = t0 + worker.backoff(1) + timedelta(seconds=1)
    assert await run_worker(db, now=later)
    job = await job_repo.get_by_doc(db, doc_id)
    assert job["status"] == "succeeded"
    assert job["attempts"] == 2


async def test_gives_up_after_max_attempts(db):
    doc_id = await seed_job(db, max_attempts=3)
    handlers = {"index_document": flaky}
    t = datetime.now(UTC)
    for _ in range(3):
        assert await run_worker(db, handlers=handlers, now=t)
        t += timedelta(minutes=5)

    job = await job_repo.get_by_doc(db, doc_id)
    assert job["status"] == "failed"
    assert job["attempts"] == 3
    doc = await db["documents"].find_one({"_id": ObjectId(doc_id)})
    assert doc["status"] == "failed"
    assert "下游超时" in doc["error"]


async def test_expired_lease_is_reclaimed_and_stale_worker_is_fenced(db):
    """worker A 领走后 "卡死", 租约过期后 B 接手; A 醒来后的写入被围栏挡掉."""
    doc_id = await seed_job(db)
    t0 = datetime.now(UTC)
    stale = await job_repo.claim(db, "A", LEASE, t0)
    assert stale is not None

    # 租约还没过期, B 领不到
    assert await job_repo.claim(db, "B", LEASE, t0 + timedelta(seconds=30)) is None

    # 过期了, B 领到, **正在处理中**
    fresh = await job_repo.claim(db, "B", LEASE, t0 + LEASE * 2)
    assert fresh is not None
    assert fresh.attempts == stale.attempts + 1

    # 此时 A 醒过来想标记失败. 状态仍是 running, 只有 attempts 能区分 A 和 B -
    # 围栏让 A 的写入落空. 没有围栏的话, B 手上的任务会被 A 改成 failed.
    assert await job_repo.mark_failed(db, stale, "A 迟到的错误") is False
    assert (await job_repo.get_by_doc(db, doc_id))["status"] == "running"

    assert await job_repo.mark_succeeded(db, fresh) is True
    assert (await job_repo.get_by_doc(db, doc_id))["status"] == "succeeded"


async def test_job_that_keeps_crashing_workers_is_given_up(db):
    """每次都在处理中把 worker 搞崩 (租约一直过期) 的任务, 次数用完后不再领取执行."""
    doc_id = await seed_job(db, max_attempts=2)
    t = datetime.now(UTC)
    for _ in range(2):
        assert await job_repo.claim(db, "crashy", LEASE, t) is not None
        t += LEASE * 2  # 没有收尾, 租约过期

    assert await run_worker(db, now=t)
    job = await job_repo.get_by_doc(db, doc_id)
    assert job["status"] == "failed"
    assert "Lease expired" in job["last_error"]


# - 心跳续租 -


async def test_heartbeat_keeps_a_long_job_from_being_reclaimed(db):
    """任务比租约长: 心跳一直续租, 别的 worker 领不走; 跑完正常收尾, 文档 ready."""
    doc_id = await seed_job(db)
    lease = timedelta(seconds=0.3)  # 每 0.1 秒续一次

    async def slow(db_, job):
        await asyncio.sleep(0.8)  # 比租约长得多
        return IndexStats(chars=2, parents=1, chunks=1)

    run = asyncio.create_task(
        worker.run_once(db, worker_id="A", lease=lease, handlers={"index_document": slow})
    )
    await asyncio.sleep(0.5)  # 已经超过最初的租约
    assert await job_repo.claim(db, "B", lease, datetime.now(UTC)) is None
    assert await run
    assert (await job_repo.get_by_doc(db, doc_id))["status"] == "succeeded"
    doc = await db["documents"].find_one({"_id": ObjectId(doc_id)})
    assert doc["status"] == "ready"


async def test_lost_lease_stops_the_handler_and_leaves_the_document_alone(db):
    """续租落空 (任务已被别人接手): 停下处理函数, 不收尾, 也不改文档状态."""
    doc_id = await seed_job(db)
    lease = timedelta(seconds=0.3)
    finished = False

    async def slow(db_, job):
        nonlocal finished
        await asyncio.sleep(5)
        finished = True
        return IndexStats(chars=2, parents=1, chunks=1)

    run = asyncio.create_task(
        worker.run_once(db, worker_id="A", lease=lease, handlers={"index_document": slow})
    )
    await asyncio.sleep(0.05)
    # 模拟 B 接手了这个任务: attempts 变了, A 的围栏令牌失效
    await db["jobs"].update_one({}, {"$inc": {"attempts": 1}})
    assert await asyncio.wait_for(run, timeout=2)
    assert not finished
    assert (await job_repo.get_by_doc(db, doc_id))["status"] == "running"  # 留给 B 收尾
    doc = await db["documents"].find_one({"_id": ObjectId(doc_id)})
    assert doc["status"] == "processing"  # A 不写 ready


async def test_claim_skips_retired_kinds(db):
    """库里留着已经下线的任务类型 (以前补向量用的 embed_document): 不领, 也不去动它的文档."""
    doc_id = await seed_job(db)
    await db["jobs"].update_one({"doc_id": doc_id}, {"$set": {"kind": "embed_document"}})
    await doc_repo.set_status(db, doc_id, "ready")

    assert not await run_worker(db)
    assert (await db["jobs"].find_one({"doc_id": doc_id}))["status"] == "queued"
    doc = await db["documents"].find_one({"_id": ObjectId(doc_id)})
    assert doc["status"] == "ready"


# - 每日额度的边界 -


async def test_zero_limit_allows_nothing(db):
    from app.modules.settings.repositories import quota as quota_repo

    expires = datetime.now(UTC) + timedelta(days=1)
    assert not await quota_repo.try_consume(db, "u1:today", 0, expires)


async def test_concurrent_first_requests_both_get_a_turn(db):
    """当天第一次, 两个请求同时扣: 都插入, 后到的撞唯一索引 - 不能因此被当成 "用完了"."""
    from app.modules.settings.repositories import quota as quota_repo

    expires = datetime.now(UTC) + timedelta(days=1)
    results = await asyncio.gather(
        *(quota_repo.try_consume(db, "u1:today", 6, expires) for _ in range(5))
    )
    assert all(results)
    assert await quota_repo.used(db, "u1:today") == 5
