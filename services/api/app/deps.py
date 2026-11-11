"""FastAPI 依赖注入.

这是 FastAPI 最核心的机制. 它解决的问题是:
"每个接口都需要数据库连接 / 当前用户 / 权限校验, 怎么复用而不重复写?"

依赖是一个可调用对象, FastAPI 在处理请求时自动求值并注入参数.
它可以嵌套 (依赖依赖别的依赖), 可以带缓存 (同一请求内只求值一次),
可以抛异常中断请求 - 所以鉴权天然就是一个依赖.
"""

import secrets
from typing import Annotated

from fastapi import Depends, Header

from app.config import get_settings
from app.db import Database, get_db
from app.errors import UnauthorizedError
from app.llm import GatewayFactory, LLMGateway, get_gateway_factory, get_llm

# 对应Express中step3: 自己拿数据库连接
Db = Annotated[Database, Depends(get_db)]

# 而 get_current_user_id 的参数又标注了 Header()
# 所以 FastAPI 会去请求头里读取 x_user_id (下划线会自动对应到 X-User-Id)
async def get_current_user_id(
    x_user_id: Annotated[str | None, Header()] = None,
) -> str:
    """当前用户 id: 读 X-User-Id 请求头, 作为 owner_id 交给所有业务接口.
    --------------------------------------------------------------
    旧版 (Day 1-3): 不做注册登录, Next.js 把写死的 demo-user 放进这个头.
    需要真鉴权时, 把这个函数换成 "解析 JWT -> 查用户".
    --------------------------------------------------------------
    现在 (接入 GitHub / Google 登录后): 这个函数一行没改, 登录放在了 Next.js.
      1. 用户在 Next.js 点 GitHub / Google 登录, Auth.js 走完 OAuth 授权码流程,
         拿到该平台的账号 id
      2. 拼成稳定的用户 id, 如 "github:12345", "google:1098...",
         加密进 JWT, 存在 httpOnly cookie 里
      3. 之后每次请求, Next.js 服务端从 cookie 取出 id,
         填进 X-User-Id (apps/web/src/lib/api/client.ts)
      4. FastAPI 照旧读这个头, 按 owner_id 隔离数据

    所以 FastAPI 不解析 JWT, 也没有用户表. 它只信任 Next.js (见 require_internal_key),
    Next.js 填的是谁, 就当作是谁. 哪天要 FastAPI 自己验 JWT, 也只改这一个函数,
    下游接口一行不动 - 这就是依赖注入的价值.
    """
    if not x_user_id:
        raise UnauthorizedError("missing X-User-Id header")
    return x_user_id

# 类型是 str, 但它的值要通过调用 get_current_user_id 来获得 (这就是 Depends, 依赖注入)
# 对应Express中step1: 自己读请求头, 自己鉴权
CurrentUserId = Annotated[str, Depends(get_current_user_id)]

# 平台的 LLM 网关 (没配平台 key 时是 None) 和 "用用户自己的 key 建网关" 的工厂. 测试里各自换成假实现
PlatformLlm = Annotated[LLMGateway | None, Depends(get_llm)]
UserLlmFactory = Annotated[GatewayFactory, Depends(get_gateway_factory)]


async def require_internal_key(
    x_internal_key: Annotated[str | None, Header()] = None,
) -> None:
    """服务间鉴权: 只有知道密钥的调用方 (Next.js 服务端) 能访问业务接口.

    为什么需要它: 上面的 X-User-Id 只是一个声明, 本身没有防伪能力, 谁都能填.
    本地开发没关系; 一旦部署到公网, 任何人 curl 一下 Railway 的地址,
    填上别人的 user id, 就能读到别人的知识库 - 数据隔离形同虚设.

    浏览器从不直接调 FastAPI (Day 1 的 BFF 结构: 浏览器 → Next.js → FastAPI),
    所以只要 FastAPI 只认 Next.js, X-User-Id 就只能由 Next.js 来填.
    密钥存在 Vercel 和 Railway 的环境变量里, 浏览器永远看不到.

    secrets.compare_digest 而不是 ==: == 在第一个不同的字符就返回,
    攻击者能通过响应时间的微小差异逐字符猜出密钥 (时序攻击). compare_digest 耗时恒定.

    分工: 用户是谁, 由 Next.js 的登录会话 (Auth.js) 决定;
    这里只确认请求来自 Next.js, 不验证用户本身.
    """
    expected = get_settings().internal_api_key
    if not expected:
        return  # 本地开发: 未配置 (或留空) 就不检查. 开发环境以外不会走到这里: 启动时就要求必须配置
    if x_internal_key is None or not secrets.compare_digest(x_internal_key, expected):
        raise UnauthorizedError("invalid or missing X-Internal-Key")
