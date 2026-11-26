"""响应外壳 (成功 / 失败的统一形状) 和分页: 所有接口共用."""

from typing import Any, Literal

from pydantic import BaseModel, Field

from app.core.errors import ErrorCode


class Page[T](BaseModel):
    items: list[T]
    total: int

    @classmethod
    def of(cls, items: list[T]) -> "Page[T]":
        """不分页的列表: total 就是条数. 以后真分页时 total 是总条数, 和 items 长度不同."""
        return cls(items=items, total=len(items))


# - 响应外壳: 所有 JSON 响应 (成功和失败) 都是 {code, message, data, ...} 这一个形状 -
#
#   成功  {"code": 0, "message": "ok", "data": <资源>}          HTTP 200 / 201
#   失败  {"code": 4040101, "message": "...", "data": null,
#          "retryable": false, "details": {}}                 HTTP 404 (= 错误码前三位)
#
# HTTP 状态码照常用真实的: 前端的 openapi-fetch, 浏览器开发者工具, 线上监控都按它区分成功和失败.
# code 只是把同一件事在 body 里再说一遍, 让前端不看状态码也能判断 (成功固定是 0, 失败是 7 位错误码).
# 不包外壳的只有三种: 204 删除 (没有 body), SSE 问答流 (事件有自己的格式), /health (给平台探活用).


class Resp[T](BaseModel):
    """成功响应的外壳. 路由的返回类型写成 Resp[KnowledgeBase], FastAPI 就按它生成响应和 OpenAPI;
    函数体里用 ok(...) 包一下返回值."""

    code: Literal[0] = 0
    message: str = "ok"
    data: T


def ok[T](data: T) -> Resp[T]:
    """成功响应: 把资源包进外壳."""
    return Resp[T](data=data)


class ErrorBody(BaseModel):
    """一个错误 (失败响应去掉 data 的部分). 流式问答中途出错时, SSE 的 error 事件的 data 就是这个形状.

    code      给程序判断 (前后端的契约, 见 errors.py 的编号规则)
    message   给开发者和日志看, 前端不直接展示
    retryable 前端据此决定要不要显示 "重试"
    details   给前端拼文案用的结构化参数, 比如 {"max_bytes": 4194304}
    """

    code: ErrorCode
    message: str
    retryable: bool
    details: dict[str, Any] = Field(default_factory=dict)


class ErrorResponse(ErrorBody):
    """所有失败响应的响应体: 和成功响应同一个外壳, data 是 null, 多出 retryable 和 details.
    包括 422 校验失败和 500.

    在路由的 responses= 里声明它, 错误响应才会出现在 OpenAPI 里 -
    不声明的话, 前端生成的类型里根本看不到 "这个接口会返回 404".
    """

    data: None = None


def error_response_doc(description: str) -> dict[str, Any]:
    """OpenAPI 里一条错误响应的声明, 用在 responses= 里.

    不写成 {"model": ErrorResponse}: 那样 FastAPI 会套用路由的 response_class,
    流式问答接口的错误就会被登记成 text/event-stream, 生成的前端类型就错了. 所以手写 content.
    """
    return {
        "description": description,
        "content": {
            "application/json": {"schema": {"$ref": "#/components/schemas/ErrorResponse"}}
        },
    }
