"""FastAPI 应用入口.

ASGI 是什么:
  WSGI 是同步的(Web Server Gateway Interface) - 一个请求占一个线程, 等 I/O 时线程阻塞在那里, 什么都干不了.
  ASGI 是异步的(Asynchronous Server Gateway Interface) - 只有一个事件循环, 上面跑很多协程, 等 I/O 时让出控制权去处理别的请求.
  对于本项目 "大量时间在等数据库和等大模型" 的服务来说, 更适合ASGI.
  FastAPI 是建在 Starlette(ASGI 框架)之上的 (负责 依赖注入, Pydantic 校验, 自动生成 OpenAPI), uvicorn 是 ASGI 服务器.

  用 Node 类比: Starlette相当于Express / Koa, FastAPI相当于NestJS
"""

import asyncio
import contextlib
import socket
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import timedelta
from typing import Any

import sentry_sdk
from fastapi import APIRouter, Depends, FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.openapi.utils import get_openapi
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.routing import Route

from app.core import cleanup, kv, metrics, tracing
from app.core import db as database
from app.core.config import get_settings
from app.core.errors import DomainError, ErrorCode
from app.core.logs import LogEvent, log_event
from app.core.schemas import ErrorResponse, error_response_doc
from app.deps import authenticate, require_internal_key
from app.indexes import ensure_all_indexes
from app.llm import get_llm
from app.mcp import server as mcp_server
from app.modules.agenda import api as agenda_api
from app.modules.agenda import router as agenda
from app.modules.ask import api as ask_api
from app.modules.ask import router as ask
from app.modules.auth import api as auth_api
from app.modules.auth import router_auth as auth
from app.modules.auth import router_sessions as sessions
from app.modules.documents import api as documents_api
from app.modules.documents import router as documents
from app.modules.documents.jobs import worker
from app.modules.knowledge_bases import api as kb_api
from app.modules.knowledge_bases import router as knowledge_bases
from app.modules.knowledge_graph import api as graph_api
from app.modules.knowledge_graph import router as graph
from app.modules.learn import api as learn_api
from app.modules.learn import router as learn
from app.modules.learn.graph import checkpoint
from app.modules.learner_profile import router as learner_profile
from app.modules.memory import api as memory_api
from app.modules.memory import router as memory
from app.modules.profile import router as profile
from app.modules.public_libraries import router as public_libraries
from app.modules.search import router as search
from app.modules.settings import api as settings_api
from app.modules.settings import router as settings
from app.rag.web import fetch as web_fetch


# lifespan 是应用的 "开机和关机" 函数. 它不处理任何请求, 只负责服务启动时准备好资源, 服务停止时把资源收回.
@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    """生命周期: yield 之前是启动, 之后是关闭.
    yield 之前  →  启动时执行一次, 执行完才开始接请求
    yield      →  应用在这里一直运行, 处理所有请求
    yield 之后  →  收到停止信号 (Ctrl+C, 部署新版本) 后执行一次

    连接池, 索引, 后台任务都在这里起落, 不要放在模块顶层 -
    放顶层会导致 import 这个模块就产生副作用, 测试会很难写.
    """
    settings = get_settings()
    # 链路追踪 (app/core/tracing.py): 按 ASKFOLIO_TRACING 决定发不发、发到哪; 默认关
    tracing.setup()
    metrics.setup()
    # 连上数据库MongoDB
    await database.connect(settings.mongo_url, settings.db_name)
    db = database.get_db()
    # 创建索引
    await ensure_all_indexes(db)
    # 学习链路的存档器: 另一个 (同步) 客户端, 见 app/modules/learn/graph/checkpoint.py
    await checkpoint.connect(settings.mongo_url, settings.db_name)

    # asyncio: Python 版的事件循环
    #   整个进程只有一个事件循环：一个事件循环（一个线程）
    #   ├── 处理 API 请求 A
    #   ├── 处理 API 请求 B
    #   └── worker.run_forever          ← 后台任务，一直在转
    # 
    # 为什么需要worker? - 上传一个文档, 接口会立刻返回 pending, 不会等它处理完
    # 上传请求 → 存原文 + 在 jobs 里放一张任务单 → 立刻返回 pending
    #                                     │
    # 后台 worker: 不停地领任务 → 解析和索引 → 改状态为 succeeded 或 failed
    # jobs 集合就是一个任务队列, worker 是处理这个队列的人
    worker_task: asyncio.Task[None] | None = None
    # role (config.role): 同一个镜像, 两种启动方式. api 只接请求; worker 只跑后台 (文档处理、每日 Agent);
    # all 两样都做 (本地开发、只开一个实例时). 拆开以后, 一下子传几十份 PDF 只让后台排队变长, 不拖慢别人的提问
    background_here = settings.role != "api"
    if settings.worker_enabled and background_here:
        # create_task 的意思是: 把这个协程交给事件循环去调度, 我不等它, 接着往下走. 它返回一个 Task 对象, 就是这个后台任务的把手, 之后可以拿它来取消或等待.
        # run_forever 是一项工作, create_task 是把这项工作交给事件循环的那个动作.
        worker_task = asyncio.create_task(
            # run_forever: 一个永不停止的循环
            # 这个循环和 API 能共用一个线程, 靠的是每个 await.
            # worker 等数据库返回, 或者在 asyncio.sleep 里睡觉时, 会把控制权交还给事件循环, 事件循环就趁这段时间去处理 API 请求:
            worker.run_forever(
                db,
                worker_id=f"{socket.gethostname()}:{id(_app)}", # 用来标识是谁领了任务 (主机名加对象 id)
                lease=timedelta(seconds=settings.job_lease_seconds), # 租约时间: worker 领到一个任务后, 这个任务归它所有的时长, 超时没完成就允许别人重新领
                poll_interval=settings.worker_poll_seconds, # 轮询间隔: worker 间隔多久检查一次任务队列
            )
        )

    # 什么时候走到yield? - 启动时就会走到, 大概在启动后不到一秒, 等连上数据库, 建完索引, create_task 返回之后, 应用就准备好了, 可以开始接请求了
    # uvicorn 启动
    #   → lifespan 开始执行
    #       连上数据库, 建索引
    #       create_task(run_forever)   ← worker 被排进事件循环, 这一行立刻返回
    #       yield                      ← 停在这里, uvicorn 开始接请求
    #... 服务运行期间, lifespan 一直停在 yield 上...
    # 每日后台 Agent: 每小时看一次谁今天还没跑 (整理记忆 → 算今天到期的复习 → 写一句提醒).
    # 记忆的后台整理也是它的第一步, 不再单独起一个循环
    agenda_task: asyncio.Task[None] | None = None
    if settings.daily_agent and background_here:
        agenda_task = asyncio.create_task(agenda_api.run_forever(db, get_llm()))

    # MCP 服务端的会话管理器 (Claude Code / Cursor 连进来查知识库, 见 app/mcp/server.py)
    async with mcp_server.running():
        yield
    # yield 之后  →  收到停止信号 (Ctrl+C, Railway部署新版本) 后执行一次
    # 关闭顺序: 先停 worker, 再断数据库. 反过来 worker 会在没有连接的库上报错.
    # 正在执行的任务被取消后保持 running, 租约过期后由下一次启动重新领取.
    if agenda_task is not None:
        agenda_task.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await agenda_task
    if worker_task is not None:
        worker_task.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await worker_task
    await kv.close()  # 共享状态是 Redis 时关掉连接池
    metrics.shutdown()  # 把还没发出去的指标发完
    tracing.shutdown()  # 把还没发出去的 span 发完
    await checkpoint.disconnect()
    await database.disconnect()

# Sentry 必须在创建 app 之前初始化, 它要在 FastAPI/Starlette 上挂钩子来捕获未处理异常.
# 没有 DSN 就什么都不做 - 本地和测试不上报.
_settings = get_settings()
if _settings.sentry_dsn:
    sentry_sdk.init(
        dsn=_settings.sentry_dsn,
        environment=_settings.environment,
        # 性能追踪按 10% 采样: 全量采样在免费档很快用完额度
        traces_sample_rate=0.1,
        # 不上报请求体, 请求头里的个人信息 (用户上传的文档内容不该出现在 Sentry 里)
        send_default_pii=False,
    )

# 创建应用
# 每个接口都可能返回的错误, 在这里统一登记进 OpenAPI.
# 登记了 422, FastAPI 就不再自动加它默认的 HTTPValidationError (那是旧的 {"detail": [...]} 格式).
app = FastAPI(
    title="Askfolio API",
    lifespan=lifespan,
    responses={
        401: error_response_doc("缺少用户身份，或服务间密钥不对"),
        422: error_response_doc("请求参数校验失败，details.fields 列出出错的字段"),
        500: error_response_doc("服务器内部错误"),
    },
)


def _openapi() -> dict[str, Any]:
    """在默认的 OpenAPI 上补登记错误响应的 schema.

    error_response_doc() 手写了 $ref 指向 ErrorResponse (原因见它的 docstring),
    但 FastAPI 只登记被 response_model / {"model": ...} 引用过的模型 -
    不补的话 $ref 指向空处, 前端生成类型会失败.
    """
    if app.openapi_schema is None:
        schema = get_openapi(title=app.title, version=app.version, routes=app.routes)
        error_schema = ErrorResponse.model_json_schema(ref_template="#/components/schemas/{model}")
        schemas = schema.setdefault("components", {}).setdefault("schemas", {})
        schemas.update(error_schema.pop("$defs", {}))
        schemas["ErrorResponse"] = error_schema
        app.openapi_schema = schema
    return app.openapi_schema


app.openapi = _openapi  # type: ignore[method-assign]

app.add_middleware(
    CORSMiddleware,
    allow_origins=get_settings().cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# 删除时的连带清理 (core/cleanup.py): 被删的一方只发通知, 谁跟着删在这里登记.
# 顺序和拆模块之前一样: 文档 (连同索引数据) → 学习数据 → 问答历史; 知识库本身最后由知识库模块删.
cleanup.on_knowledge_base_deleting(
    documents_api.delete_for_kb,
    learn_api.delete_for_kb,
    ask_api.delete_for_kb,
    memory_api.delete_for_kb,
    graph_api.delete_for_kb,
    kb_api.delete_members_for_kb,  # 公共库下架: 谁添加过它的记录
)
cleanup.on_documents_deleted(learn_api.delete_for_docs)

# 免费问答的次数按「在手机 App 里登录过没有」分 (网页 3 次 / App 用户 6 次); auth 又要用 settings, 所以由这里交给 settings
settings_api.use_app_user_check(auth_api.is_app_user)

# 本机代理的「假 IP」: 开发环境显式打开时才放行 (app/rag/web/fetch.py)
web_fetch.trust_fake_ip_dns(get_settings().web_fetch_trusts_fake_ip)

# 记忆整理要读作答 (learn) 和提问 (ask); 它们又要取记忆, 所以由这里交给 memory, 不让 memory 自己 import
memory_api.use_activity(
    memory_api.Activity(
        answers_since=learn_api.answers_since,
        questions_since=ask_api.questions_since,
    )
)

# 挂载路由
# 把各组路由规则挂到应用上, 规则才真正生效.
# 路由按 "谁能调" 分成三组, 每组先挂到一个 APIRouter 上, 再把它挂到应用上.
# dependencies=: 组里的每个接口都先过一遍这一组的检查, 新加的 router 挂进组里就自动受保护,
# 不会因为漏写一处而裸奔. /health 不在任何一组 - 平台的健康检查不会带密钥.
# (Day 15 之前只有 internal 一组: 所有接口都只给 Next.js.)
#   user_api  业务接口. Next.js (服务间密钥 + X-User-Id) 或手机 App (访问令牌) 都能调,
#             见 deps.authenticate
#   internal  只给 Next.js: 网页登录那一刻的 /auth/* (它们相信调用方说的 "这个账号登录了")
#   public    手机 App 的登录接口 /session/*: 不要密钥 (App 里放不了密钥), 每一种登录由后端自己核实
user_api = APIRouter(dependencies=[Depends(authenticate)])
for router in (
    knowledge_bases.router,
    knowledge_bases.shares,
    documents.kb_documents,
    documents.kb_photo_pages,
    documents.documents,
    public_libraries.router,
    search.router,
    documents.import_quotas,
    documents.recent_files,
    ask.router,
    settings.router,
    learn.router,
    learn.settings_router,
    profile.router,
    learner_profile.router,
    memory.router,
    agenda.router,
    graph.router,
    sessions.me,
):
    user_api.include_router(router)
app.include_router(user_api)

internal = APIRouter(dependencies=[Depends(require_internal_key)])
internal.include_router(auth.router)
app.include_router(internal)

app.include_router(sessions.router)
app.include_router(settings.public)  # GET /app/config: App 一打开就问 (还没登录)

# MCP: 不走上面几组的认证 (客户端带的是个人访问令牌, 由 mcp_server.handle 自己认), 也不进 OpenAPI.
# 用 Route 而不是 mount: mount 只匹配 /mcp/ 开头的路径, 客户端填的 /mcp 会先被 307 重定向一次
app.router.routes.append(
    Route(mcp_server.PATH, mcp_server.handle, methods=["GET", "POST", "DELETE"])
)

# 所有错误都在这里变成同一种响应体 {code, message, data: null, retryable, details}
# (外壳见 core/schemas.py).
# 四个入口: 我们自己的领域异常, 框架的 HTTPException (路由不存在等), 请求校验失败, 未捕获的异常.
# 前端只需要认一种格式 (packages/core/src/api/errors.ts, 网页和手机 App 共用).


def _error_response(
    code: ErrorCode,
    message: str,
    *,
    retryable: bool = False,
    details: dict[str, Any] | None = None,
) -> JSONResponse:
    body = ErrorResponse(code=code, message=message, retryable=retryable, details=details or {})
    # details 里有 retry_after (秒) 的 (短信发太快、模型闸门满了): 同时放进标准的 Retry-After 响应头,
    # 浏览器以外的客户端、代理和监控也看得懂
    retry_after = (details or {}).get("retry_after")
    headers = {"Retry-After": str(retry_after)} if isinstance(retry_after, int) else None
    return JSONResponse(
        status_code=code.http_status, content=body.model_dump(mode="json"), headers=headers
    )


@app.exception_handler(DomainError)
async def domain_error_handler(request: Request, exc: DomainError) -> JSONResponse:
    # LLM 的错误只有在流开始前发生时才会走到这里 (见 ask/services/ask.py 的 start_answer)
    if exc.code.http_status >= 500:
        # 5xx 的领域错误 = 我们依赖的服务 (模型, 短信) 出了问题, 不是用户的错: 记一条, 线上才查得到.
        # 故障演练 (2026-11-19) 发现批改失败时日志里什么都没有
        log_event(
            LogEvent.REQUEST_FAILED_UPSTREAM,
            path=request.url.path,
            code=int(exc.code),
            error=exc.message,
        )
    return _error_response(exc.code, exc.message, retryable=exc.retryable, details=exc.details)


# 框架自己抛的 HTTPException: 只有路由不存在, 方法不对这两种 (我们的代码不抛 HTTPException)
_CODE_BY_HTTP_STATUS = {
    status.HTTP_404_NOT_FOUND: ErrorCode.ROUTE_NOT_FOUND,
    status.HTTP_405_METHOD_NOT_ALLOWED: ErrorCode.METHOD_NOT_ALLOWED,
}


@app.exception_handler(StarletteHTTPException)
async def http_exception_handler(_request: Request, exc: StarletteHTTPException) -> JSONResponse:
    code = _CODE_BY_HTTP_STATUS.get(exc.status_code, ErrorCode.INTERNAL_ERROR)
    return _error_response(code, str(exc.detail))


@app.exception_handler(RequestValidationError)
async def validation_error_handler(_request: Request, exc: RequestValidationError) -> JSONResponse:
    # 只留 loc / msg / type: 原始的 errors() 里还有 input (用户提交的原文) 和 ctx (可能不能序列化)
    fields = [{"loc": e["loc"], "msg": e["msg"], "type": e["type"]} for e in exc.errors()]
    return _error_response(
        ErrorCode.VALIDATION_FAILED, "request validation failed", details={"fields": fields}
    )


@app.exception_handler(Exception)
async def unhandled_error_handler(_request: Request, _exc: Exception) -> JSONResponse:
    # 返回给前端的只有一句固定的话, 不带异常内容 (可能含内部细节).
    # 异常本身在这个处理器返回后仍会继续往上抛: uvicorn 打印堆栈, Sentry 照常上报.
    return _error_response(ErrorCode.INTERNAL_ERROR, "internal server error", retryable=True)


@app.get("/health")
async def health() -> dict[str, str]:
    """存活检查 (liveness): 进程活着, 能处理 HTTP 就返回 ok. 不碰任何依赖."""
    return {"status": "ok"}


@app.get("/health/ready", responses={503: {"description": "数据库不可用"}})
async def ready() -> JSONResponse:
    """就绪检查 (readiness): 能不能真正干活 - 这里是 "数据库连得上吗".

    两种检查回答不同的问题:
      liveness  失败 → 进程卡死了, 平台应该**重启**它
      readiness 失败 → 进程没问题但依赖不可用, 平台应该**先别把流量切过来**
    Railway 部署新版本时会反复请求这个地址, 返回 200 才把流量从旧版本切到新版本.
    所以一个连不上数据库的新版本永远不会上线, 旧版本继续服务 - 这就是零停机部署的前提.
    """
    try:
        await database.get_db().command("ping")
    except Exception as e:
        return JSONResponse(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            content={"status": "unavailable", "detail": type(e).__name__},
        )
    return JSONResponse(content={"status": "ok"})
