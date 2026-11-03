"""FastAPI 依赖注入。

这是 FastAPI 最核心的机制。它解决的问题是：
「每个接口都需要数据库连接 / 当前用户 / 权限校验，怎么复用而不重复写？」

依赖是一个可调用对象，FastAPI 在处理请求时自动求值并注入参数。
它可以嵌套（依赖依赖别的依赖）、可以带缓存（同一请求内只求值一次）、
可以抛异常中断请求 —— 所以鉴权天然就是一个依赖。
"""

import secrets
from typing import Annotated

from fastapi import Depends, Header, HTTPException, status

from app.config import get_settings
from app.db import Database, get_db

# 而 get_current_user_id 的参数又标注了 Header()
# 所以 FastAPI 会去请求头里读取 x_user_id（下划线会自动对应到 X-User-Id）
async def get_current_user_id(
    x_user_id: Annotated[str | None, Header()] = None,
) -> str:
    """认证的替身。

    这一版不做注册登录，直接读请求头。但注意：**数据隔离的代码路径是真的**。
    等到需要真鉴权时，只要把这一个函数换成「解析 JWT → 查用户」，
    下游所有接口一行都不用改 —— 这就是依赖注入的价值。
    """
    if not x_user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="missing X-User-Id header",
        )
    return x_user_id

# 对应Express中step3: 自己拿数据库连接
Db = Annotated[Database, Depends(get_db)]

# 类型是 str，但它的值要通过调用 get_current_user_id 来获得（这就是 Depends，依赖注入）
# 对应Express中step1: 自己读请求头，自己鉴权
CurrentUserId = Annotated[str, Depends(get_current_user_id)]


async def require_internal_key(
    x_internal_key: Annotated[str | None, Header()] = None,
) -> None:
    """服务间鉴权：只有知道密钥的调用方（Next.js 服务端）能访问业务接口。

    为什么需要它：上面的 X-User-Id 是「认证的替身」，谁都能填。
    本地开发没关系；一旦部署到公网，任何人 curl 一下 Railway 的地址、
    填上别人的 user id，就能读到别人的知识库 —— 数据隔离形同虚设。

    浏览器从不直接调 FastAPI（Day 1 的 BFF 结构：浏览器 → Next.js → FastAPI），
    所以只要 FastAPI 只认 Next.js，X-User-Id 就只能由 Next.js 来填。
    密钥存在 Vercel 和 Railway 的环境变量里，浏览器永远看不到。

    secrets.compare_digest 而不是 ==：== 在第一个不同的字符就返回，
    攻击者能通过响应时间的微小差异逐字符猜出密钥（时序攻击）。compare_digest 耗时恒定。

    这仍然不是真正的用户鉴权 —— 那是 JWT / 会话的事，届时只改 get_current_user_id。
    """
    expected = get_settings().internal_api_key
    if expected is None:
        return  # 本地开发：未配置就不检查
    if x_internal_key is None or not secrets.compare_digest(x_internal_key, expected):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="invalid or missing X-Internal-Key",
        )
