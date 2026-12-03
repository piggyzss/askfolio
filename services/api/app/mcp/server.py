"""MCP 服务端: 把问答智能体用的那几个工具, 原样开放给 Claude Code / Cursor 这类 MCP 客户端.

MCP (Model Context Protocol) 是一种「让模型应用调用外部工具」的通用协议:
客户端 (Claude Code) 先问服务端「你有哪些工具」, 拿到名字、说明和参数格式, 之后由它的模型决定什么时候调.
所以这里不需要我们自己的模型, 也不花我们的钱: 检索 (search) 只用到嵌入, 和上传文档时一样.

    Claude Code ──POST /mcp (Authorization: Bearer afp_...)──▶ handle()
                                                              │ 1. 令牌 → 哪个令牌、谁的 (auth.api.resolve_access_token)
                                                              │    令牌的主人不是 App 用户 → 403 (auth.api.app_unlocked)
                                                              │ 2. 交给 SDK 的会话管理器, 它解析 JSON-RPC, 调下面的工具函数
                                                              ▼
                                         工具函数 ── 3. 限流 + 花星星 + 记用量 (_admit → auth.api.admit_token_call)
                                                  ── 4. tools.api.REGISTRY (和问答智能体同一份)

几个决定:
- **无状态** (stateless_http): 每个请求独立, 不在内存里记会话. 这样部署几个实例、重启都不受影响;
  代价是不能由服务端主动推消息 (这几个工具也用不着).
- **只回 JSON** (json_response): 工具都是一问一答, 不需要流式.
- **认证用个人访问令牌**, 不用 OAuth: 用户在网页设置页生成一个 afp_ 开头的令牌, 填进客户端的配置.
  令牌只能查, 不能改 (工具里没有写操作). OAuth 留到以后做 (见文档「先不做」).
- **只给 App 用户** (在手机 App 里登录过 = 买过 App, 和网页版的 Learn 同一个口径): 生成令牌的接口已经挡了,
  这里每个请求还要再查一次, 因为门加上之前生成的令牌还在. 不是 App 用户就回 403 和一句英文说明,
  请求不交给 SDK. 代价是每个请求多一次按 _id 计数的查询, 很便宜.
- **每个工具都要传 kb_id**: 一个人有好几个知识库, 先 list_knowledge_bases 看有哪些.
  权限和问答一样 (tools.api.open_context 里的 require_usable): 主人, 或者添加了这个公共知识库的人.
- **限流只数工具调用**: 每个令牌每分钟 30 次、每天 500 次, 每个人 (所有令牌加起来) 每天 1000 次 (config.py 的 mcp_calls_*).
  握手 (initialize) 和「有哪些工具」(tools/list) 不算: 它们不碰知识库, 客户端每次连上都要发.
  超了不回 HTTP 429, 而是作为工具的错误 (isError) 返回一句话: 客户端的模型读得到, 会告诉用户等多久;
  429 在有些客户端里只会变成一个看不懂的连接错误.
"""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from contextvars import ContextVar
from typing import Annotated

from mcp.server.mcpserver import MCPServer
from mcp.server.mcpserver.exceptions import ToolError as McpToolError
from mcp.server.streamable_http_manager import StreamableHTTPSessionManager
from mcp.server.transport_security import TransportSecuritySettings
from pydantic import Field
from starlette.responses import JSONResponse
from starlette.types import Receive, Scope, Send

from app.core import db as database
from app.core.errors import DomainError
from app.core.logs import LogEvent, log_event
from app.modules.auth.api import (
    CallRefused,
    TokenCaller,
    admit_token_call,
    app_unlocked,
    resolve_access_token,
)
from app.modules.knowledge_bases.api import list_owned
from app.modules.tools.api import REGISTRY, ToolError, ToolOutput, open_context

PATH = "/mcp"

# 这次请求是哪个令牌、谁的 (handle 里认证后设置). SDK 在同一个请求里调工具函数, ContextVar 会跟着传过去
_caller: ContextVar[TokenCaller] = ContextVar("mcp_caller")

server = MCPServer(
    name="askfolio",
    instructions=(
        "Search the user's Askfolio knowledge bases (their uploaded documents). "
        "Start with list_knowledge_bases to get a kb_id, then search; use get_outline and "
        "read_section for whole processes, lists or tables. Quote the filename when you answer. "
        "Documents record requirements and intent and may be out of date: where they conflict "
        "with the code, the code is what runs now. Point out the conflict."
    ),
)

KbId = Annotated[str, Field(description="Knowledge base id from list_knowledge_bases.")]


def _render(out: ToolOutput) -> str:
    """ToolOutput → 给客户端模型看的一段文字. 原文块带文件名和位置, 方便它在回答里注明出处."""
    parts = [out.text]
    for i, e in enumerate(out.evidence, 1):
        where = f" · {e.where}" if e.where else ""
        parts.append(f"[{i}] {e.filename}{where} (doc {e.doc_id})\n{e.text}")
    return "\n\n".join(parts)


def _wait(seconds: int) -> str:
    if seconds < 120:
        return f"{seconds} seconds"
    if seconds < 2 * 3600:
        return f"{round(seconds / 60)} minutes"
    return f"about {round(seconds / 3600)} hours"


def _refusal(r: CallRefused) -> str:
    """被限流时给客户端模型看的话: 撞了哪道闸、上限多少、等多久."""
    match r.limit:
        case "token_minute":
            what = f"Rate limit reached for this access token ({r.max_calls} calls per minute)"
        case "token_day":
            what = f"Daily limit reached for this access token ({r.max_calls} calls per day, UTC)"
        case "user_day":
            what = (
                "Daily limit reached for this Askfolio account across all its access tokens "
                f"({r.max_calls} calls per day, UTC)"
            )
        case "stars":
            # 0 点 (UTC) 回满, 或者在 App 里买加油包 (买了马上能用): 让模型告诉用户, 由用户决定
            return (
                "This Askfolio account is out of stars "
                f"(Askfolio tools cost 1 star per {r.max_calls} calls). "
                f"Daily stars refill in {_wait(r.retry_after_seconds)} (00:00 UTC), "
                "or the user can buy a star pack in the Askfolio iPhone app. "
                "Tell the user; do not retry until they have more stars."
            )
    return f"{what}. Retry in {_wait(r.retry_after_seconds)}. Do not retry before then."


async def _admit(tool: str) -> TokenCaller:
    """每个工具函数第一件事: 过限流, 开着星星时花星星, 记一笔用量. 被挡下 → 工具错误 (isError), 工具本身不执行."""
    caller = _caller.get()
    refused = await admit_token_call(database.get_db(), caller, tool)
    if refused is not None:
        raise McpToolError(_refusal(refused))
    return caller


async def _run(name: str, kb_id: str, args: dict[str, object]) -> str:
    caller = await _admit(name)
    db = database.get_db()
    try:
        ctx = await open_context(db, caller.user_id, kb_id)
        return _render(await REGISTRY[name].call(ctx, args))
    except ToolError as e:
        raise McpToolError(str(e)) from e
    except DomainError as e:  # 知识库不存在 / 不是自己的
        raise McpToolError(f"{e.message}. Call list_knowledge_bases for valid ids.") from e


@server.tool(
    name="list_knowledge_bases",
    description="List the user's knowledge bases (id, name, description, document count).",
)
async def list_knowledge_bases() -> str:
    caller = await _admit("list_knowledge_bases")
    kbs = await list_owned(database.get_db(), caller.user_id)
    if not kbs:
        return "No knowledge bases yet. The user can create one at askfolio."
    return "Knowledge bases (id: name — description, documents):\n" + "\n".join(
        f"- {k.id}: {k.name}"
        + (f" — {k.description}" if k.description else "")
        + f", {k.document_count} docs"
        for k in kbs
    )


# 下面六个 (四个查文档的 + 最后两个知识点图谱的) 都是 tools.api.REGISTRY 的同名工具:
# 说明直接用那边的 (只写一处), 参数多一个 kb_id. 加上面的 list_knowledge_bases, 一共七个工具.
# 参数逐个写出来 (而不是收一个 dict) 是为了让 SDK 从函数签名生成参数格式, 客户端看得到每个参数的说明.


@server.tool(name="search", description=REGISTRY["search"].description)
async def search(
    kb_id: KbId,
    query: Annotated[str, Field(description="What to look for, in the documents' own words.")],
    doc_ids: Annotated[
        list[str] | None, Field(description="Only search these documents (ids).")
    ] = None,
) -> str:
    return await _run("search", kb_id, {"query": query, "doc_ids": doc_ids})


@server.tool(name="list_documents", description=REGISTRY["list_documents"].description)
async def list_documents(kb_id: KbId) -> str:
    return await _run("list_documents", kb_id, {})


@server.tool(name="get_outline", description=REGISTRY["get_outline"].description)
async def get_outline(
    kb_id: KbId, doc_id: Annotated[str, Field(description="Document id.")]
) -> str:
    return await _run("get_outline", kb_id, {"doc_id": doc_id})


@server.tool(name="read_section", description=REGISTRY["read_section"].description)
async def read_section(
    kb_id: KbId,
    doc_id: Annotated[str, Field(description="Document id.")],
    section_id: Annotated[str, Field(description="Section id from get_outline.")],
) -> str:
    return await _run("read_section", kb_id, {"doc_id": doc_id, "section_id": section_id})


# 知识点图谱的两个工具 (GraphRAG): 知识库生成过图谱才有内容, 没有时会告诉客户端改用 search


@server.tool(name="list_topics", description=REGISTRY["list_topics"].description)
async def list_topics(kb_id: KbId) -> str:
    return await _run("list_topics", kb_id, {})


@server.tool(name="concept_relations", description=REGISTRY["concept_relations"].description)
async def concept_relations(
    kb_id: KbId, name: Annotated[str, Field(description="Concept name, e.g. from list_topics.")]
) -> str:
    return await _run("concept_relations", kb_id, {"name": name})


# ----------------------------------------------------------------------------- HTTP 入口

_manager: StreamableHTTPSessionManager | None = None


@asynccontextmanager
async def running() -> AsyncIterator[None]:
    """启动 SDK 的会话管理器 (main.py 的 lifespan 里进入). 它规定一个实例只能 run 一次,
    所以每次启动新建一个 (测试里每个用例也各起一个)."""
    global _manager
    manager = StreamableHTTPSessionManager(
        app=server._lowlevel_server,  # MCPServer 没有公开它; 它自己的 streamable_http_app 也是这么建的
        json_response=True,
        stateless=True,
        # SDK 默认只允许 localhost 的 Host 头 (防 DNS 重绑定, 针对的是跑在本机的服务端).
        # 我们是公网服务, 靠令牌认证, 关掉这项检查
        security_settings=TransportSecuritySettings(enable_dns_rebinding_protection=False),
    )
    async with manager.run():
        _manager = manager
        try:
            yield
        finally:
            _manager = None


def _unauthorized(message: str) -> JSONResponse:
    return JSONResponse(
        {"error": "unauthorized", "message": message},
        status_code=401,
        headers={"WWW-Authenticate": 'Bearer realm="askfolio"'},
    )


# 令牌对, 但主人没在 App 里登录过: 说清楚怎么解锁. 客户端多半把它原样显示给用户, 所以写给人看
APP_REQUIRED_MESSAGE = (
    "Connecting AI tools to Askfolio is for Askfolio app users. "
    "Sign in once in the Askfolio iPhone app with the same account, then try again."
)


class _Endpoint:
    """/mcp 的 ASGI 入口: 先认令牌, 再交给会话管理器.

    写成类而不是函数: Starlette 的 Route 收到普通函数会当成「收 Request 返回 Response」的接口,
    收到可调用对象才当成原始的 ASGI 应用 (会话管理器要直接读写 receive / send).
    """

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        await _handle(scope, receive, send)


handle = _Endpoint()


async def _handle(scope: Scope, receive: Receive, send: Send) -> None:
    if scope["type"] != "http":
        return
    headers = dict(scope["headers"])
    auth = headers.get(b"authorization", b"").decode()
    token = auth.removeprefix("Bearer ").strip() if auth.startswith("Bearer ") else ""
    db = database.get_db()
    caller = await resolve_access_token(db, token) if token else None
    if caller is None:
        message = (
            "Create a personal access token in Askfolio settings and send it as a Bearer token."
        )
        await _unauthorized(message)(scope, receive, send)
        return
    if not await app_unlocked(db, caller.user_id):
        log_event(LogEvent.MCP_REQUIRES_APP, user=caller.user_id, token=caller.token_id)
        response = JSONResponse(
            {"error": "app_required", "message": APP_REQUIRED_MESSAGE}, status_code=403
        )
        await response(scope, receive, send)
        return
    if _manager is None:  # lifespan 没起 (不该发生)
        await JSONResponse({"error": "starting"}, status_code=503)(scope, receive, send)
        return
    reset = _caller.set(caller)
    try:
        await _manager.handle_request(scope, receive, send)
    finally:
        _caller.reset(reset)
