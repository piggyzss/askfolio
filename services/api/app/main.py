"""FastAPI 应用入口。

ASGI 是什么：
  WSGI 是同步的 —— 一个请求占一个线程，等 I/O 时线程阻塞在那里。
  ASGI 是异步的 —— 一个事件循环上跑很多协程，等 I/O 时让出控制权去处理别的请求。
  对「大量时间在等数据库和等大模型」的服务来说，这个差别是数量级的。
  FastAPI 是建在 Starlette（ASGI 框架）之上的，uvicorn 是 ASGI 服务器。
"""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app import db as database
from app.config import get_settings
from app.repositories import knowledge_bases as kb_repo
from app.routers import knowledge_bases


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    """生命周期：yield 之前是启动，之后是关闭。

    连接池、索引、后台任务都在这里起落，不要放在模块顶层 ——
    放顶层会导致 import 这个模块就产生副作用，测试会很难写。
    """
    settings = get_settings()
    await database.connect(settings.mongo_url, settings.db_name)
    await kb_repo.ensure_indexes(database.get_db())
    yield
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


@app.get("/health")
async def health() -> dict[str, str]:
    """健康检查。D3 部署时平台会靠它判断实例是否就绪。"""
    return {"status": "ok"}
