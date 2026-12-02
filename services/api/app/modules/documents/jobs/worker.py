"""后台 worker: 从 jobs 集合里领任务, 执行, 收尾.

和 API 跑在**同一个进程, 同一个事件循环**里 (lifespan 里 create_task 启动; ASKFOLIO_ROLE=api 的实例不启动它,
=worker 的实例只跑它). 这能成立的前提是 handler 全程 await I/O, 不做长时间的 CPU 计算 -
否则它会卡住事件循环, API 请求也跟着卡. 吃 CPU 的解析 (PDF / DOCX) 放在子进程里 (rag/parser 的 parse_isolated).

run_once 和 run_forever 分开: 测试直接调 run_once, 一步一步推进状态机,
不用起后台循环, 不用 sleep 等待 - 确定性的测试才是可信的测试.
"""

import asyncio
from collections.abc import Callable, Coroutine, Mapping
from datetime import UTC, datetime, timedelta
from typing import Any

from app.core.db import Database
from app.core.errors import PermanentJobError
from app.core.logs import LogEvent, log_event
from app.llm import gate
from app.modules.documents.index.services.indexing import index_document
from app.modules.documents.jobs import repository as job_repo
from app.modules.documents.jobs.repository import INDEX_JOB, Job
from app.modules.documents.repositories import documents as doc_repo
from app.modules.documents.schemas import IndexStats

# 这里只是定义了一个类型别名：给「处理函数应该长什么样」起个名字
# - Callable[[参数类型...], 返回类型]：表示「一个可以调用的东西」，也就是函数。
# - [Database, Job]：这个函数接收两个参数，第一个是数据库，第二个是任务。
# - Coroutine[Any, Any, IndexStats]：这个函数返回一个协程 -> IndexStats 形式的函数
# 一个 async def 函数名(db: Database, job: Job) -> IndexStats 形式的函数
# 例如：async def index_document(db: Database, job: Job) -> IndexStats:
Handler = Callable[[Database, Job], Coroutine[Any, Any, IndexStats]]

# 任务类型 → 处理函数的登记表
# 这里是关键：为什么await job_repo.enqueue(db, INDEX_JOB, existing.id, owner_id)中把INDEX_JOB加入job队列时，知道它其实是index_document
# 就是因为这里维护的这个登记表：INDEX_JOB: index_document
DEFAULT_HANDLERS: Mapping[str, Handler] = {
    INDEX_JOB: index_document,
}


def backoff(attempts: int) -> timedelta:
    """指数退避: 第 1 次失败等 2s, 第 2 次 4s, 第 3 次 8s... 封顶 60s.

    为什么不立刻重试? 失败常常是下游过载 (数据库, 模型 API),
    立刻重试等于在对方最难受的时候再补一刀. 等一等, 给它恢复的时间.
    生产环境还会加随机抖动 (jitter), 避免一批同时失败的任务又同时重试.
    """
    return timedelta(seconds=min(2 ** attempts, 60))


class LeaseLostError(Exception):
    """续租失败: 任务已经被别的 worker 接手了, 这边停下, 结果交给对方."""


async def _run_with_heartbeat(
    db: Database, job: Job, handler: Handler, lease: timedelta
) -> IndexStats:
    """执行处理函数, 同时每隔 1/3 个租约续一次租 (心跳).

    处理函数放进一个单独的 Task, 这边每次最多等 1/3 个租约:
      - 处理完了 → 返回结果 (处理函数抛的异常也原样抛出)
      - 还没完   → 续租; 续租落空说明租约已经丢了 (比如数据库卡了很久), 取消处理函数, 不再白算
    为什么是 1/3: 续租本身也可能慢或失败一次, 留出余量, 不至于一次抖动就丢了租约.
    finally 里的 cancel: run_once 自己被取消时 (应用关闭), 处理函数也要一起停.
    """
    task = asyncio.create_task(handler(db, job))
    interval = lease.total_seconds() / 3
    try:
        while True:
            done, _ = await asyncio.wait({task}, timeout=interval)
            if done:
                return task.result()
            if not await job_repo.renew_lease(db, job, lease):
                raise LeaseLostError
    finally:
        task.cancel()


async def _give_up(db: Database, job: Job, error: str, cause: PermanentJobError | None = None) -> None:
    """标成失败. cause 带着给用户看的错误码 (比如字数超了) 时一起记到文档上, 前端显示本地化的原因."""
    if await job_repo.mark_failed(db, job, error):
        code = cause.user_code if cause else None
        await doc_repo.set_status(
            db,
            job.doc_id,
            "failed",
            error=error,
            error_code=int(code) if code is not None else None,
            error_details=cause.details if cause and code is not None else None,
        )


# 处理一个任务的完整流程
# 领任务 → 检查 → 标 processing → 执行 → 按结果收尾
                    #           ↑
                    #  这一步就是 _run_with_heartbeat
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
    # run_forever注释中说的：领一个任务，失败就返回false，睡 poll_interval 秒
    job = await job_repo.claim(db, worker_id, lease, now)
    if job is None:
        return False

    # ------------------------------执行前的检查--------------------------------
    # 检查1: attempts 超过上限 -
    # worker 每次都在处理这个任务时崩掉 (比如它会把进程搞崩), 再试也没用.
    if job.attempts > job.max_attempts:
        await _give_up(db, job, "Lease expired too many times; this job may be crashing the worker")
        return True

    # 检查2: 任务类型未知 -
    handler = handlers.get(job.kind)
    if handler is None:
        await _give_up(db, job, f"未知的任务类型 {job.kind}")
        return True

    await doc_repo.set_status(db, job.doc_id, "processing")
    try:
        stats = await _run_with_heartbeat(db, job, handler, lease)
    except LeaseLostError:
        log_event(LogEvent.JOB_LEASE_LOST_RUNNING, job=job.id)
    except PermanentJobError as e:
        await _give_up(db, job, str(e), e)
    except Exception as e:
        # 注意 asyncio.CancelledError 继承自 BaseException, 不会被这里接住 -
        # 应用关闭时任务被取消, 就让它保持 running, 等租约过期后被重新领取.
        error = f"{type(e).__name__}: {e}"
        if job.attempts >= job.max_attempts:
            await _give_up(db, job, error)
        else:
            log_event(LogEvent.JOB_WILL_RETRY, job=job.id, attempt=job.attempts, error=error)
            await job_repo.schedule_retry(db, job, error, now + backoff(job.attempts))
    else:
        if not await job_repo.mark_succeeded(db, job):
            # 围栏挡住了: 租约已过期, 任务被别人领走了. handler 是幂等的, 所以无害;
            # 文档状态也不写 - 那是现在持有租约的 worker 的事
            log_event(LogEvent.JOB_LEASE_LOST_AT_FINISH, job=job.id)
        else:
            # 先确认 "这次领取有效" (带围栏), 再写 ready: 过期的 worker 改不了文档状态
            await doc_repo.set_status(db, job.doc_id, "ready", stats=stats)
    return True


async def run_forever(
    db: Database,
    *,
    worker_id: str,
    lease: timedelta,
    poll_interval: float,
) -> None:
    """领一个任务并处理（run_once） / 没领到 → 睡 poll_interval 秒再看

    单个任务的意外异常只记日志, 不能让整个循环退出 - 否则一个 bug 会让所有后续任务都没人处理.
    """
    # 这个循环里发起的模型调用 (分节、建议问题) 都算后台: 在全局模型闸门里排在用户的请求后面 (app/llm/gate.py).
    # ContextVar 会被 create_task 复制进每个任务的处理函数里
    with gate.background():
        await _loop(db, worker_id=worker_id, lease=lease, poll_interval=poll_interval)


async def _loop(db: Database, *, worker_id: str, lease: timedelta, poll_interval: float) -> None:
    while True:
        try:
            did_work = await run_once(db, worker_id=worker_id, lease=lease)
        except Exception:
            # run_once 里出了意料之外的异常，只记日志、不退出循环
            log_event(LogEvent.WORKER_LOOP_CRASHED, exc_info=True)
            did_work = False
        if not did_work:
            # 没有任务时它怎么知道要睡觉？谁来通知它？-> 没有人通知它。它是自己去看的 -> 这种机制叫轮询（polling）
            # 具体过程：
            # 1. run_forever 调用 run_once
            # 2. run_once 去数据库领任务（claim）。没有能领的任务，数据库返回空，run_once 就返回 False
            # 3. run_forever 看到 False，睡 poll_interval 秒（config.py 里默认是 1 秒），然后回到第 1 步，再去看一次
            await asyncio.sleep(poll_interval)
