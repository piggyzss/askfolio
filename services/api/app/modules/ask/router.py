"""问答接口 (链路 B 的第 3 层).

协议: Server-Sent Events (SSE). 响应体是一行行文本, 每个事件长这样:

    event: delta
    data: {"text": "你好"}

    (空行表示一个事件结束)

一共五种事件:
    step    - 「查找过程」的一步 (只有复杂问题交给智能体时才有, 在 sources 之前, 可能有好几个)
              {"kind": "plan" | "tool" | "check" | "limit", "tool", "target", "passages", "docs",
               "sections", "text", "error"}; 前端按 kind / tool 选文案
    sources - 回答前的最后一个准备事件: 这次回答能引用的来源
              {"items": [{n, doc_id, filename, char_start, char_end}]}.
              回答里的 [n] 对应 items 里的 n; 没检索到时 items 是空的
    delta  - 一段回答文字, 可能有很多个
    done   - 正常结束, 带 stop_reason 和 token 用量, 恰好一个
    error  - 流开始之后出错 (这时状态码已经是 200, 改不了), 最多一个, 之后流结束.
              data 是 ErrorBody: 普通失败响应去掉 data 字段的部分, 前端用同一套文案处理

为什么用 SSE 而不是 WebSocket: 问答是 "一问, 一长串答" 的单向推送,
SSE 就是普通的 HTTP 响应, 能穿过 Vercel, 代理和负载均衡, 不需要额外的连接升级和心跳.
WebSocket 适合双向, 长连接的场景 (协同编辑, 聊天室).
"""

import json
from collections.abc import AsyncIterator
from dataclasses import asdict
from typing import Annotated

import sentry_sdk
from fastapi import APIRouter, Query
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from app.core.errors import ErrorCode, LLMError
from app.core.logs import LogEvent, log_event
from app.core.schemas import ErrorBody, Page, Resp, error_response_doc, ok
from app.deps import CurrentUserId, Db, PlatformLlm, UserLlmFactory
from app.llm import Completion, TextDelta
from app.modules.ask.agent.graph import Step
from app.modules.ask.schemas import AskHistoryItem
from app.modules.ask.services import ask as ask_service
from app.modules.ask.services import history
from app.modules.documents import api as documents
from app.modules.documents.schemas import AskSuggestion

router = APIRouter(tags=["ask"])



class AskRequest(BaseModel):
    """conversation_id: 多轮对话的会话 id (前端开一段新对话时生成). 不传 = 和以前一样, 每问独立."""

    question: str = Field(min_length=1, max_length=2000)
    conversation_id: str | None = Field(default=None, pattern=r"^[A-Za-z0-9_-]{8,64}$")


class EventStreamResponse(StreamingResponse):
    """只为了让 OpenAPI 里 200 的 content-type 写成 text/event-stream."""

    media_type = "text/event-stream"


def _sse(event: str, data: dict[str, object]) -> str:
    # ensure_ascii=False: 中文按原样发送, 不转成 \uXXXX
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


def _sse_error(body: ErrorBody) -> str:
    return _sse("error", body.model_dump(mode="json"))


async def _to_sse(kb_id: str, events: AsyncIterator[ask_service.AskEvent]) -> AsyncIterator[str]:
    try:
        async for ev in events:
            if isinstance(ev, Step):
                yield _sse("step", asdict(ev))
            elif isinstance(ev, ask_service.Sources):
                items = [s.model_dump(mode="json", exclude={"deleted"}) for s in ev.items]
                # query 只在追问被改写过时才有 (多轮对话), 平常的格式不变
                yield _sse("sources", {"items": items} | ({"query": ev.query} if ev.query else {}))
            elif isinstance(ev, TextDelta):
                yield _sse("delta", {"text": ev.text})
            elif isinstance(ev, Completion):
                # 用量已由 ask/services/ask.py 记进 llm_usage 集合; 日志里也留一行, 在 Railway 里能看
                log_event(
                    LogEvent.ASK_COMPLETED,
                    kb=kb_id,
                    model=ev.model,
                    stop=ev.stop_reason,
                    tokens_in=ev.input_tokens,
                    tokens_out=ev.output_tokens,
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
        log_event(LogEvent.ASK_STREAM_FAILED, kb=kb_id, error=str(e))
        yield _sse_error(ErrorBody(code=e.code, message=e.message, retryable=e.retryable))
    except Exception as e:
        # 状态码早就发出去了, 异常再往上抛只会让连接莫名断开.
        # 手动报给 Sentry, 再给前端一个能显示的错误事件.
        sentry_sdk.capture_exception(e)
        log_event(LogEvent.ASK_STREAM_CRASHED, exc_info=True, kb=kb_id)
        yield _sse_error(
            ErrorBody(
                code=ErrorCode.INTERNAL_ERROR,
                message="unexpected error while generating the answer",
                retryable=True,
            )
        )


@router.post(
    "/knowledge-bases/{kb_id}/ask",
    response_class=EventStreamResponse,
    responses={
        200: {
            "description": "SSE 流：（复杂问题先有若干 step）一个 sources，再若干 delta，最后一个 done 或 error"
        },
        404: error_response_doc("知识库不存在，或不属于当前用户"),
        409: error_response_doc("知识库里还没有可用的文档（没有文档，或都还没处理完）"),
        422: error_response_doc("用户自己的 key / 模型被服务商拒绝了"),
        429: error_response_doc("今天的免费额度用完了（用户也没有配置自己的 key）/ 平台今天的预算用完了（PLATFORM_BUDGET_EXHAUSTED）/ 同时在出的回答太多（TOO_MANY_ANSWERS）"),
        502: error_response_doc("LLM 拒绝了平台的请求（key 无效、参数错误）"),
        503: error_response_doc("LLM 未配置或暂时不可用"),
    },
)
async def ask(
    kb_id: str,
    payload: AskRequest,
    db: Db,
    owner_id: CurrentUserId,
    platform: PlatformLlm,
    factory: UserLlmFactory,
) -> EventStreamResponse:
    events = await ask_service.start_answer(
        db, platform, factory, owner_id, kb_id, payload.question, payload.conversation_id
    )
    return EventStreamResponse(
        _to_sse(kb_id, events),
        headers={
            # no-transform: 禁止中间层 (CDN, 压缩) 改写响应体, 压缩会把小块攒成大块
            "Cache-Control": "no-cache, no-transform",
            # 告诉 nginx 一类的反向代理不要攒着数据再发, 否则 "流式" 会变成一次性到达
            "X-Accel-Buffering": "no",
        },
    )


@router.get(
    "/knowledge-bases/{kb_id}/history",
    responses={404: error_response_doc("知识库不存在，或不属于当前用户")},
)
async def list_history(
    kb_id: str,
    db: Db,
    owner_id: CurrentUserId,
    before: Annotated[str | None, Query(description="上一页最早那条的 id，取比它更早的")] = None,
    limit: Annotated[int, Query(ge=1, le=50)] = 20,
) -> Resp[Page[AskHistoryItem]]:
    """问答历史, 最新的在前, 每次一页. 只有主人能看.

    total 是全部条数: 前端已经拿到的条数小于它, 就说明更早的还有.
    """
    items, total = await history.list_history(db, owner_id, kb_id, before=before, limit=limit)
    return ok(Page(items=items, total=total))


@router.get(
    "/knowledge-bases/{kb_id}/suggestions",
    responses={404: error_response_doc("知识库不存在，或没有权限")},
)
async def list_suggestions(
    kb_id: str, db: Db, user_id: CurrentUserId
) -> Resp[list[AskSuggestion]]:
    """建议问题: 从这个知识库的文档里出, 检索验证过; 各文档轮流, 新的文档在前.

    能读这个知识库就能看.
    """
    return ok(await documents.list_suggestions(db, user_id, kb_id))
