"""FastAPI 依赖注入。

这是 FastAPI 最核心的机制。它解决的问题是：
「每个接口都需要数据库连接 / 当前用户 / 权限校验，怎么复用而不重复写？」

依赖是一个可调用对象，FastAPI 在处理请求时自动求值并注入参数。
它可以嵌套（依赖依赖别的依赖）、可以带缓存（同一请求内只求值一次）、
可以抛异常中断请求 —— 所以鉴权天然就是一个依赖。
"""

from typing import Annotated

from fastapi import Depends, Header, HTTPException, status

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
