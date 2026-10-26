"""FastAPI 应用入口。

ASGI 是什么：
  WSGI 是同步的 —— 一个请求占一个线程，等 I/O 时线程阻塞在那里。
  ASGI 是异步的 —— 一个事件循环上跑很多协程，等 I/O 时让出控制权去处理别的请求。
  对「大量时间在等数据库和等大模型」的服务来说，这个差别是数量级的。
  FastAPI 是建在 Starlette（ASGI 框架）之上的，uvicorn 是 ASGI 服务器。
"""

import asyncio
import contextlib
import socket
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import timedelta

from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app import db as database
from app.config import get_settings
from app.errors import (
    ConflictError,
    DomainError,
    FileTooLargeError,
    NotFoundError,
    UnsupportedFileTypeError,
)
from app.repositories import documents as doc_repo
from app.repositories import jobs as job_repo
from app.repositories import knowledge_bases as kb_repo
from app.routers import documents, knowledge_bases
from app.services import worker


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    """生命周期：yield 之前是启动，之后是关闭。

    连接池、索引、后台任务都在这里起落，不要放在模块顶层 ——
    放顶层会导致 import 这个模块就产生副作用，测试会很难写。
    """
    settings = get_settings()
    await database.connect(settings.mongo_url, settings.db_name)
    db = database.get_db()
    for repo in (kb_repo, doc_repo, job_repo):
        await repo.ensure_indexes(db)

    worker_task: asyncio.Task[None] | None = None
    if settings.worker_enabled:
        worker_task = asyncio.create_task(
            worker.run_forever(
                db,
                worker_id=f"{socket.gethostname()}:{id(_app)}",
                lease=timedelta(seconds=settings.job_lease_seconds),
                poll_interval=settings.worker_poll_seconds,
            )
        )
    yield
    # 关闭顺序：先停 worker，再断数据库。反过来 worker 会在没有连接的库上报错。
    # 正在执行的任务被取消后保持 running，租约过期后由下一次启动重新领取。
    if worker_task is not None:
        worker_task.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await worker_task
    await database.disconnect()

# 创建应用
app = FastAPI(title="Atlas API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=get_settings().cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# 挂载路由
# 把knowledge_bases.router这一组规则挂到应用上，规则才真正生效
app.include_router(knowledge_bases.router)
app.include_router(documents.router)

# 领域异常 → HTTP 状态码，全项目只在这里翻译一次。
# 第 4 层抛「不存在」，第 3 层决定它叫 404 —— 这就是分层表里「接口层负责把领域异常翻译成状态码」。
_STATUS_BY_ERROR: dict[type[DomainError], int] = {
    NotFoundError: status.HTTP_404_NOT_FOUND,
    ConflictError: status.HTTP_409_CONFLICT,
    FileTooLargeError: status.HTTP_413_CONTENT_TOO_LARGE,
    UnsupportedFileTypeError: status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
}


@app.exception_handler(DomainError)
async def domain_error_handler(_request: Request, exc: DomainError) -> JSONResponse:
    code = _STATUS_BY_ERROR.get(type(exc), status.HTTP_400_BAD_REQUEST)
    return JSONResponse(status_code=code, content={"detail": str(exc)})


@app.get("/health")
async def health() -> dict[str, str]:
    """健康检查。D3 部署时平台会靠它判断实例是否就绪。"""
    return {"status": "ok"}
