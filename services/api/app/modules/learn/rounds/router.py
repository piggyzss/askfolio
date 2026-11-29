"""一轮练习的接口: 开一轮, 交答案, 读一轮的当前状态, 语音作答的纠错.

    POST /knowledge-bases/{kb_id}/learn/rounds   开一轮, 返回第 1 题 (level=report: 从学习报告开的自适应一轮)
    POST /learn/rounds/{round_id}/answer         交答案, 返回批改 + 下一题 / 追问 / 讲解 / 收获
    GET  /learn/rounds/{round_id}                当前状态 (刷新页面, Continue)
    GET  /learn/rounds/{round_id}/events         自适应: 后台准备下一步的进度 (SSE 推送), 好了推最终状态
    POST /learn/rounds/{round_id}/dictation      语音作答说完后, 对照题目和原文改掉听错的字

由 learn/router.py 挂上 (那里统一加 "只给 App 用户" 的门).
每个请求现搭一张图 (很快, 只是把节点和边登记一下), 装上存档器和 "取原文 / 出题批改" 的实现.
"""

from collections.abc import AsyncIterator
from typing import Annotated, Any

import sentry_sdk
from fastapi import APIRouter, Depends, status
from langgraph.checkpoint.base import BaseCheckpointSaver

from app.core.config import get_settings
from app.core.errors import DomainError, ErrorCode
from app.core.logs import LogEvent, log_event
from app.core.schemas import ErrorBody, Resp, error_response_doc, ok
from app.core.sse import PING, STREAM_HEADERS, EventStreamResponse, sse
from app.deps import CurrentUserId, Db, PlatformLlm, UserLlmFactory
from app.modules.learn.graph.checkpoint import get_checkpointer
from app.modules.learn.graph.demo import DemoTutor
from app.modules.learn.graph.tutor import LLMTutor
from app.modules.learn.rounds.schemas import (
    LearnAnswer,
    LearnDictation,
    LearnRound,
    LearnRoundCreate,
)
from app.modules.learn.rounds.services import dictation
from app.modules.learn.rounds.services import round as service
from app.modules.learn.rounds.services import setup as round_setup
from app.modules.learn.services.passages import DocumentPassages
from app.modules.settings import api as llm_access

router = APIRouter()


def get_learning(
    user_id: CurrentUserId,
    platform: PlatformLlm,
    factory: UserLlmFactory,
    checkpointer: Annotated[BaseCheckpointSaver[str], Depends(get_checkpointer)],
) -> round_setup.Learning:
    """真的实现: 原文按章节取, 出题批改调模型. 测试里用 dependency_overrides 整个换掉.

    开发环境的 e2e 测试用户用演示版 (不调模型, 结果固定), 见 app/modules/learn/graph/demo.py.
    """
    demo = get_settings().is_demo_user(user_id)
    return round_setup.Learning(
        checkpointer=checkpointer,
        platform=platform,
        factory=factory,
        passages=DocumentPassages,
        tutor=(lambda gateway, on_usage: DemoTutor()) if demo else LLMTutor,
        demo=demo,
    )


Learning = Annotated[round_setup.Learning, Depends(get_learning)]

_ROUND_ERRORS: dict[int | str, dict[str, Any]] = {
    404: error_response_doc("这一轮不存在, 不是你的, 或者已经过期"),
    502: error_response_doc("模型批改的输出用不了, 可以重试"),
}


@router.post(
    "/knowledge-bases/{kb_id}/learn/rounds",
    status_code=status.HTTP_201_CREATED,
    responses={
        404: error_response_doc("知识库不存在或没有权限"),
        409: error_response_doc("这个范围里没有可以出题的原文"),
        429: error_response_doc("今天免费的学习轮数用完了 / 平台今天的预算用完了 / 同时在出的太多"),
        502: error_response_doc("模型出题的输出用不了, 可以重试"),
        503: error_response_doc("服务器没有配置模型"),
    },
)
async def start_round(
    kb_id: str, payload: LearnRoundCreate, db: Db, user_id: CurrentUserId, learning: Learning
) -> Resp[LearnRound]:
    # 出题要等模型: 占一个 "同时在出的回答" 名额 (和提问共用上限), 处理完归还
    async with llm_access.hold_answer_slot(db, user_id):
        return ok(await service.start_round(db, learning, user_id, kb_id, payload))


@router.post(
    "/learn/rounds/{round_id}/answer",
    responses={
        **_ROUND_ERRORS,
        409: error_response_doc("交的不是正在等的那一步 (details: index, follow_up; 自适应还有 lesson, preparing)"),
    },
)
async def answer(
    round_id: str, payload: LearnAnswer, db: Db, user_id: CurrentUserId, learning: Learning
) -> Resp[LearnRound]:
    async with llm_access.hold_answer_slot(db, user_id):  # 批改 / 追问要等模型
        return ok(await service.answer(db, learning, user_id, round_id, payload))


@router.get("/learn/rounds/{round_id}", responses=_ROUND_ERRORS)
async def get_round(
    round_id: str, db: Db, user_id: CurrentUserId, learning: Learning
) -> Resp[LearnRound]:
    return ok(await service.get_round(db, learning, user_id, round_id))


@router.get(
    "/learn/rounds/{round_id}/events",
    response_class=EventStreamResponse,
    responses={
        200: {
            "description": "SSE 流: 若干个 progress ({stage}: deciding / retrying / fallback / finishing), "
            "最后一个 round (和 GET /learn/rounds/{round_id} 同样的形状; 等太久还没准备好时 preparing 仍是 true, "
            "重新连一次); 出错时最后是 error (ErrorBody)"
        },
        **_ROUND_ERRORS,
    },
)
async def round_events(
    round_id: str, db: Db, user_id: CurrentUserId, learning: Learning
) -> EventStreamResponse:
    """自适应的一轮交完答案后, 下一步在后台准备 (模型现想下一题). 页面订阅这个接口等它, 不用每秒读一次状态.

    为什么是 SSE 不是 WebSocket: 这里只有服务器往页面推 (进度 + 最后的状态), 页面不用往回说话;
    SSE 是普通的 HTTP 响应, 和提问的流走同一条路 (网页经 Next.js 转发, 手机直接连).
    """
    view = await service.get_round(db, learning, user_id, round_id)  # 权限在流开始之前查: 404 能正常返回
    return EventStreamResponse(
        _round_sse(round_id, service.follow(db, learning, user_id, round_id, view)),
        headers=STREAM_HEADERS,
    )


async def _round_sse(round_id: str, events: AsyncIterator[tuple[str, Any]]) -> AsyncIterator[str]:
    try:
        async for event, data in events:
            if event == "ping":
                yield PING
            elif event == "round":
                yield sse("round", data.model_dump(mode="json"))
            else:
                yield sse(event, data)
    except DomainError as e:
        yield sse("error", ErrorBody(code=e.code, message=e.message, retryable=e.retryable).model_dump(mode="json"))
    except Exception as e:
        # 状态码早就发出去了: 手动报给 Sentry, 再给页面一个能显示的错误事件, 页面退回读一次状态
        sentry_sdk.capture_exception(e)
        log_event(LogEvent.LEARN_PREPARE_FAILED, exc_info=True, round=round_id, error="events stream")
        yield sse(
            "error",
            ErrorBody(
                code=ErrorCode.INTERNAL_ERROR, message="unexpected error while waiting", retryable=True
            ).model_dump(mode="json"),
        )


@router.post("/learn/rounds/{round_id}/dictation", responses=_ROUND_ERRORS)
async def fix_dictation(
    round_id: str,
    payload: LearnDictation,
    db: Db,
    user_id: CurrentUserId,
    learning: Learning,
    platform: PlatformLlm,
) -> Resp[LearnDictation]:
    """语音作答说完后: 对照这道题和它的原文, 改掉听错的字 (中英混说时英文术语常被听成汉字).

    只改听错的, 不补内容. 平台模型, 不扣免费回答次数; 用不了模型时原样返回.
    """
    text = await dictation.fix(db, learning, user_id, round_id, payload.text, platform)
    return ok(LearnDictation(text=text))
