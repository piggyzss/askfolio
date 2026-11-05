"""问答接口（链路 B 的第 3 层）。

协议：Server-Sent Events（SSE）。响应体是一行行文本，每个事件长这样：

    event: delta
    data: {"text": "你好"}

    （空行表示一个事件结束）

一共三种事件：
    delta  —— 一段回答文字，可能有很多个
    done   —— 正常结束，带 stop_reason 和 token 用量，恰好一个
    error  —— 流开始之后出错（这时状态码已经是 200，改不了），最多一个，之后流结束。
              data 和普通错误响应里的 error 字段同一个形状（ErrorBody），前端用同一套文案处理

为什么用 SSE 而不是 WebSocket：问答是「一问、一长串答」的单向推送，
SSE 就是普通的 HTTP 响应，能穿过 Vercel、代理和负载均衡，不需要额外的连接升级和心跳。
WebSocket 适合双向、长连接的场景（协同编辑、聊天室）。
"""

import json
import logging
from collections.abc import AsyncIterator
from typing import Annotated

import sentry_sdk
from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from app.deps import CurrentUserId, Db
from app.errors import ErrorCode, LLMError
from app.llm import Completion, LLMGateway, StreamEvent, TextDelta, get_llm
from app.models import ErrorBody, error_response_doc
from app.services import ask as ask_service

log = logging.getLogger(__name__)

router = APIRouter(tags=["ask"])

Llm = Annotated[LLMGateway, Depends(get_llm)]


class AskRequest(BaseModel):
    question: str = Field(min_length=1, max_length=2000)


class EventSourceResponse(StreamingResponse):
    """只为了让 OpenAPI 里 200 的 content-type 写成 text/event-stream。"""

    media_type = "text/event-stream"


def _sse(event: str, data: dict[str, object]) -> str:
    # ensure_ascii=False：中文按原样发送，不转成 \uXXXX
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


def _sse_error(body: ErrorBody) -> str:
    return _sse("error", body.model_dump(mode="json"))


async def _to_sse(kb_id: str, events: AsyncIterator[StreamEvent]) -> AsyncIterator[str]:
    try:
        async for ev in events:
            if isinstance(ev, TextDelta):
                yield _sse("delta", {"text": ev.text})
            elif isinstance(ev, Completion):
                # Day 9 会把这行变成落库的用量记录；现在先进日志，Railway 里能看到每次花了多少
                log.info(
                    "ask completed kb=%s model=%s stop=%s in=%d out=%d",
                    kb_id,
                    ev.model,
                    ev.stop_reason,
                    ev.input_tokens,
                    ev.output_tokens,
                )
                yield _sse(
                    "done",
                    {
                        "stop_reason": ev.stop_reason,
                        "model": ev.model,
                        "input_tokens": ev.input_tokens,
                        "output_tokens": ev.output_tokens,
                    },
                )
    except LLMError as e:
        log.warning("ask stream failed kb=%s: %s", kb_id, e)
        yield _sse_error(ErrorBody(code=e.code, message=e.message, retryable=e.retryable))
    except Exception as e:
        # 状态码早就发出去了，异常再往上抛只会让连接莫名断开。
        # 手动报给 Sentry，再给前端一个能显示的错误事件。
        sentry_sdk.capture_exception(e)
        log.exception("ask stream crashed kb=%s", kb_id)
        yield _sse_error(
            ErrorBody(
                code=ErrorCode.INTERNAL_ERROR,
                message="unexpected error while generating the answer",
                retryable=True,
            )
        )


@router.post(
    "/knowledge-bases/{kb_id}/ask",
    response_class=EventSourceResponse,
    responses={
        200: {"description": "SSE 流：若干 delta，最后一个 done 或 error"},
        404: error_response_doc("知识库不存在，或不属于当前用户"),
        409: error_response_doc("知识库里还没有可用的文档（没有文档，或都还没处理完）"),
        502: error_response_doc("LLM 拒绝了请求（key 无效、参数错误）"),
        503: error_response_doc("LLM 未配置或暂时不可用"),
    },
)
async def ask(
    kb_id: str, payload: AskRequest, db: Db, owner_id: CurrentUserId, llm: Llm
) -> EventSourceResponse:
    events = await ask_service.start_answer(db, llm, owner_id, kb_id, payload.question)
    return EventSourceResponse(
        _to_sse(kb_id, events),
        headers={
            "Cache-Control": "no-cache",
            # 告诉 nginx 一类的反向代理不要攒着数据再发，否则「流式」会变成一次性到达
            "X-Accel-Buffering": "no",
        },
    )
