"""任务状态机的单元级测试：直接操作 repository / worker，不走 HTTP。

时间全部通过 now 参数注入，没有一个 sleep —— 测「退避 10 秒后重试」不需要真等 10 秒。
"""

import asyncio
from datetime import UTC, datetime, timedelta

from app.repositories import jobs as job_repo
from app.services import worker
from bson import ObjectId

LEASE = timedelta(seconds=60)


async def seed_job(db, max_attempts=3) -> str:
    """插一个文档 + 一个任务，不经过上传接口。"""
    doc_id = ObjectId()
    now = datetime.now(UTC)
    await db["documents"].insert_one(
        {"_id": doc_id, "owner_id": "u1", "status": "pending", "updated_at": now}
    )
    await db["document_blobs"].insert_one({"_id": doc_id, "owner_id": "u1", "data": b"hi"})
    await job_repo.enqueue(db, "index_document", str(doc_id), "u1", max_attempts=max_attempts)
    return str(doc_id)


async def flaky(db, job):
    raise RuntimeError("下游超时")


async def test_enqueue_is_idempotent(db):
    doc_id = await seed_job(db)
    await job_repo.enqueue(db, "index_document", doc_id, "u1")
    await job_repo.enqueue(db, "index_document", doc_id, "u1")
    assert await db["jobs"].count_documents({}) == 1


async def test_enqueue_does_not_reset_running_job(db):
    """重复入队不能把一个正在跑的任务打回 queued —— 这是 $setOnInsert 而不是 $set 的原因。"""
    doc_id = await seed_job(db)
    await job_repo.claim(db, "w1", LEASE, datetime.now(UTC))
    await job_repo.enqueue(db, "index_document", doc_id, "u1")
    assert (await job_repo.get_by_doc(db, doc_id))["status"] == "running"


async def test_concurrent_claims_get_exactly_one_winner(db):
    """10 个 worker 同时抢 1 个任务，只有一个抢到。"""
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

    assert await worker.run_once(db, worker_id="w1", lease=LEASE, handlers=handlers, now=t0)
    job = await job_repo.get_by_doc(db, doc_id)
    assert job["status"] == "queued"
    assert job["attempts"] == 1
    assert "下游超时" in job["last_error"]

    # 退避期间领不到
    assert not await worker.run_once(db, worker_id="w1", lease=LEASE, now=t0)
    # 退避结束后能领到，这次用正常 handler，成功
    later = t0 + worker.backoff(1) + timedelta(seconds=1)
    assert await worker.run_once(db, worker_id="w1", lease=LEASE, now=later)
    job = await job_repo.get_by_doc(db, doc_id)
    assert job["status"] == "succeeded"
    assert job["attempts"] == 2


async def test_gives_up_after_max_attempts(db):
    doc_id = await seed_job(db, max_attempts=3)
    handlers = {"index_document": flaky}
    t = datetime.now(UTC)
    for _ in range(3):
        assert await worker.run_once(db, worker_id="w1", lease=LEASE, handlers=handlers, now=t)
        t += timedelta(minutes=5)

    job = await job_repo.get_by_doc(db, doc_id)
    assert job["status"] == "failed"
    assert job["attempts"] == 3
    doc = await db["documents"].find_one({"_id": ObjectId(doc_id)})
    assert doc["status"] == "failed"
    assert "下游超时" in doc["error"]


async def test_expired_lease_is_reclaimed_and_stale_worker_is_fenced(db):
    """worker A 领走后「卡死」，租约过期后 B 接手；A 醒来后的写入被围栏挡掉。"""
    doc_id = await seed_job(db)
    t0 = datetime.now(UTC)
    stale = await job_repo.claim(db, "A", LEASE, t0)
    assert stale is not None

    # 租约还没过期，B 领不到
    assert await job_repo.claim(db, "B", LEASE, t0 + timedelta(seconds=30)) is None

    # 过期了，B 领到，**正在处理中**
    fresh = await job_repo.claim(db, "B", LEASE, t0 + LEASE * 2)
    assert fresh is not None
    assert fresh.attempts == stale.attempts + 1

    # 此时 A 醒过来想标记失败。状态仍是 running，只有 attempts 能区分 A 和 B ——
    # 围栏让 A 的写入落空。没有围栏的话，B 手上的任务会被 A 改成 failed。
    assert await job_repo.mark_failed(db, stale, "A 迟到的错误") is False
    assert (await job_repo.get_by_doc(db, doc_id))["status"] == "running"

    assert await job_repo.mark_succeeded(db, fresh) is True
    assert (await job_repo.get_by_doc(db, doc_id))["status"] == "succeeded"


async def test_job_that_keeps_crashing_workers_is_given_up(db):
    """每次都在处理中把 worker 搞崩（租约一直过期）的任务，次数用完后不再领取执行。"""
    doc_id = await seed_job(db, max_attempts=2)
    t = datetime.now(UTC)
    for _ in range(2):
        assert await job_repo.claim(db, "crashy", LEASE, t) is not None
        t += LEASE * 2  # 没有收尾，租约过期

    assert await worker.run_once(db, worker_id="w", lease=LEASE, now=t)
    job = await job_repo.get_by_doc(db, doc_id)
    assert job["status"] == "failed"
    assert "Lease expired" in job["last_error"]
