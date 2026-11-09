"""后台 worker: 从 jobs 集合里领任务, 执行, 收尾.

和 API 跑在**同一个进程, 同一个事件循环**里 (lifespan 里 create_task 启动).
这能成立的前提是 handler 全程 await I/O, 不做长时间的 CPU 计算 -
否则它会卡住事件循环, API 请求也跟着卡. Day 5 解析 PDF 时会遇到这个问题,
到时用 asyncio.to_thread 或拆成独立进程.

run_once 和 run_forever 分开: 测试直接调 run_once, 一步一步推进状态机,
不用起后台循环, 不用 sleep 等待 - 确定性的测试才是可信的测试.
"""

import asyncio
import logging
from collections.abc import Awaitable, Callable, Mapping
from datetime import UTC, datetime, timedelta

from app.db import Database
from app.errors import PermanentJobError
from app.repositories import documents as doc_repo
from app.repositories import jobs as job_repo
from app.repositories.jobs import Job
from app.services.indexing import index_document

log = logging.getLogger(__name__)

Handler = Callable[[Database, Job], Awaitable[None]]

DEFAULT_HANDLERS: Mapping[str, Handler] = {"index_document": index_document}


def backoff(attempts: int) -> timedelta:
    """指数退避: 第 1 次失败等 2s, 第 2 次 4s, 第 3 次 8s... 封顶 60s.

    为什么不立刻重试? 失败常常是下游过载 (数据库, 模型 API),
    立刻重试等于在对方最难受的时候再补一刀. 等一等, 给它恢复的时间.
    生产环境还会加随机抖动 (jitter), 避免一批同时失败的任务又同时重试.
    """
    return timedelta(seconds=min(2 ** attempts, 60))


async def _give_up(db: Database, job: Job, error: str) -> None:
    if await job_repo.mark_failed(db, job, error):
        await doc_repo.set_status(db, job.doc_id, "failed", error=error)


async def run_once(
    db: Database,
    *,
    worker_id: str,
    lease: timedelta,
    handlers: Mapping[str, Handler] = DEFAULT_HANDLERS,
    now: datetime | None = None,
) -> bool:
    """领一个任务并执行完. 返回是否领到了任务.

    now 可以注入: 测试里传一个 "未来的时间", 就能跳过退避等待, 不用真的 sleep.
    """
    now = now or datetime.now(UTC)
    job = await job_repo.claim(db, worker_id, lease, now)
    if job is None:
        return False

    # attempts 在 claim 时就 +1 了. 超过上限只可能是因为租约反复过期 -
    # worker 每次都在处理这个任务时崩掉 (比如它会把进程搞崩), 再试也没用.
    if job.attempts > job.max_attempts:
        await _give_up(db, job, "Lease expired too many times; this job may be crashing the worker")
        return True

    handler = handlers.get(job.kind)
    if handler is None:
        await _give_up(db, job, f"未知的任务类型 {job.kind}")
        return True

    await doc_repo.set_status(db, job.doc_id, "processing")
    try:
        await handler(db, job)
    except PermanentJobError as e:
        await _give_up(db, job, str(e))
    except Exception as e:
        # 注意 asyncio.CancelledError 继承自 BaseException, 不会被这里接住 -
        # 应用关闭时任务被取消, 就让它保持 running, 等租约过期后被重新领取.
        error = f"{type(e).__name__}: {e}"
        if job.attempts >= job.max_attempts:
            await _give_up(db, job, error)
        else:
            log.warning("job %s attempt %d failed, will retry: %s", job.id, job.attempts, error)
            await job_repo.schedule_retry(db, job, error, now + backoff(job.attempts))
    else:
        if not await job_repo.mark_succeeded(db, job):
            # 围栏挡住了: 租约已过期, 任务被别人领走了. handler 是幂等的, 所以无害.
            log.warning("job %s lease lost before completion", job.id)
    return True


async def run_forever(
    db: Database,
    *,
    worker_id: str,
    lease: timedelta,
    poll_interval: float,
) -> None:
    """有任务就连续处理, 没任务就睡 poll_interval 秒再看.

    单个任务的意外异常只记日志, 不能让整个循环退出 - 否则一个 bug 会让所有后续任务都没人处理.
    """
    while True:
        try:
            did_work = await run_once(db, worker_id=worker_id, lease=lease)
        except Exception:
            log.exception("worker loop error")
            did_work = False
        if not did_work:
            await asyncio.sleep(poll_interval)
