"""FastAPI 依赖注入.

这是 FastAPI 最核心的机制. 它解决的问题是:
"每个接口都需要数据库连接 / 当前用户 / 权限校验, 怎么复用而不重复写?"

依赖是一个可调用对象, FastAPI 在处理请求时自动求值并注入参数.
它可以嵌套 (依赖依赖别的依赖), 可以带缓存 (同一请求内只求值一次),
可以抛异常中断请求 - 所以鉴权天然就是一个依赖.
"""

import secrets
from datetime import UTC, datetime
from typing import Annotated

from fastapi import Depends, Header, Request

from app.core.config import get_settings
from app.core.db import Database, get_db
from app.core.errors import AccessTokenInvalidError, PhoneSignInUnavailableError, UnauthorizedError
from app.llm import GatewayFactory, LLMGateway, get_gateway_factory, get_llm
from app.modules.auth import api as auth_api
from app.modules.auth.clients.sms import SmsVerifier, get_sms
from app.modules.auth.services.sessions import signing_secret
from app.modules.auth.services.tokens import read_access_token

# 对应Express中step3: 自己拿数据库连接
Db = Annotated[Database, Depends(get_db)]

async def authenticate(
    authorization: Annotated[str | None, Header()] = None,
    x_internal_key: Annotated[str | None, Header()] = None,
    x_user_id: Annotated[str | None, Header()] = None,
) -> str | None:
    """这个请求是谁发的. 业务接口有两种调用方 (Day 15 起):

      Next.js 服务端 (网页, 桌面端)  X-Internal-Key + X-User-Id
          用户在 Next.js 登录 (Auth.js 的会话 cookie), Next.js 说是谁就是谁;
          后端只确认请求确实来自 Next.js (服务间密钥, 见 require_internal_key).
      手机 App                      Authorization: Bearer <访问令牌>
          App 直接调后端, 中间没有 Next.js, 密钥也不能放进 App (安装包能被拆开).
          令牌是后端自己签的 (app/modules/auth/services/tokens.py), 验签名就知道是谁.

    带了 Authorization 就只按令牌认: 令牌不对直接 401, 不会退回去读 X-User-Id
    (否则伪造一个坏令牌 + 一个 X-User-Id, 在没配密钥的环境里就能冒充别人).

    返回用户 id; 走 Next.js 那条路但没带 X-User-Id 时返回 None
    (由 get_current_user_id 决定要不要报错).
    在同一个请求里, 路由组上的检查和接口参数里的 CurrentUserId 都依赖它, FastAPI 只算一次.
    """
    if authorization is not None:
        scheme, _, token = authorization.partition(" ")
        secret = signing_secret()
        if scheme.lower() != "bearer" or not token or secret is None:
            raise AccessTokenInvalidError("invalid Authorization header")
        user_id = read_access_token(token.strip(), secret=secret, now=datetime.now(UTC))
        if user_id is None:
            raise AccessTokenInvalidError("access token is invalid or expired")
        return user_id
    await require_internal_key(x_internal_key)
    return x_user_id


def called_from_app(authorization: Annotated[str | None, Header()] = None) -> bool:
    """这个请求是不是手机 App 直接发来的 (带访问令牌). 令牌对不对由 authenticate 负责,
    这里只看来源: 业务接口都在 authenticate 后面, 令牌不对的请求走不到用它的地方."""
    return authorization is not None


FromApp = Annotated[bool, Depends(called_from_app)]


async def get_current_user_id(
    caller: Annotated[str | None, Depends(authenticate)],
    db: Annotated[Database, Depends(get_db)],
) -> str:
    """当前用户 id, 作为 owner_id 交给所有业务接口.
    --------------------------------------------------------------
    旧版 (Day 1-3): 不做注册登录, Next.js 把写死的 demo-user 放进 X-User-Id.
    --------------------------------------------------------------
    接入 GitHub / Google 登录后 (Day 3): 登录放在 Next.js (Auth.js), 后端只读 X-User-Id,
    它只信任 Next.js (见 require_internal_key), Next.js 填的是谁, 就当作是谁.
    --------------------------------------------------------------
    手机 App (Day 15): 多了一种来源, 后端自己签的访问令牌 (见 authenticate).
    下游的接口一行没改, 它们拿到的还是一个用户 id - 这就是依赖注入的价值:
    "用户从哪来" 收在一个函数里, 换来源只改这里.
    """
    if not caller:
        raise UnauthorizedError("missing X-User-Id header")
    # 顺手记下 "今天用过" (以后清理长期不用的用户靠它); 一个进程里一人一天只写一次库
    await auth_api.note_active(db, caller)
    return caller


# 类型是 str, 但它的值要通过调用 get_current_user_id 来获得 (这就是 Depends, 依赖注入)
# 对应Express中step1: 自己读请求头, 自己鉴权
CurrentUserId = Annotated[str, Depends(get_current_user_id)]

# 平台的 LLM 网关 (没配平台 key 时是 None) 和 "用用户自己的 key 建网关" 的工厂. 测试里各自换成假实现
PlatformLlm = Annotated[LLMGateway | None, Depends(get_llm)]
UserLlmFactory = Annotated[GatewayFactory, Depends(get_gateway_factory)]


def client_ip(request: Request) -> str | None:
    """发请求的客户端 IP (短信按 IP 限次数用). 直接连后端的请求 (手机 App) 用它.

    线上请求先经过平台 (Railway) 的负载均衡, 连接的来源地址是负载均衡自己;
    客户端的地址在 X-Forwarded-For 里: "客户端自己填的..., 负载均衡看到的地址", 负载均衡把它看到的追加在最后.
    最左边的是客户端随便填的 (伪造一个就能绕过按 IP 的限制), 所以从右往左数第 client_ip_hops 个
    (= 我们信任的代理有几层) 才是可信的.

    注意 uvicorn 的 --proxy-headers --forwarded-allow-ips='*' (Dockerfile) 会把 request.client
    改成 X-Forwarded-For 的**第一个** (可以伪造), 所以这里不用 request.client, 自己读原始的头.
    client_ip_hops = 0 或者没有这个头 (本地开发, 测试): 用连接的来源地址.
    """
    hops = get_settings().client_ip_hops
    forwarded = request.headers.get("x-forwarded-for")
    if hops > 0 and forwarded:
        hosts = [h.strip() for h in forwarded.split(",") if h.strip()]
        if hosts:
            return hosts[-hops] if len(hosts) >= hops else hosts[0]
    return request.client.host if request.client else None


ClientIp = Annotated[str | None, Depends(client_ip)]


def _require_sms(sms: Annotated[SmsVerifier | None, Depends(get_sms)]) -> SmsVerifier:
    """手机号登录要用的短信服务; 没配就说 "手机号登录没开" (网页登录和手机 App 的令牌登录共用)."""
    if sms is None:
        raise PhoneSignInUnavailableError("phone sign-in is not configured")
    return sms


Sms = Annotated[SmsVerifier, Depends(_require_sms)]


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
