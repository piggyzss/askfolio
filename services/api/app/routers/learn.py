"""学习接口: 开一轮, 交答案, 读一轮的当前状态.

    GET  /knowledge-bases/{kb_id}/learn          总览: 文档 → 节 (掌握程度), 没做完的一轮
    GET  /knowledge-bases/{kb_id}/learn/sections/{section_id}   一节: 状态 + 答过的题
    POST /knowledge-bases/{kb_id}/learn/rounds   开一轮, 返回第 1 题
    POST /learn/rounds/{round_id}/answer         交答案, 返回批改 + 下一题 / 追问 / 收获
    GET  /learn/rounds/{round_id}                当前状态 (刷新页面, Continue)

每个请求现搭一张图 (很快, 只是把节点和边登记一下), 装上存档器和 "取原文 / 出题批改" 的实现.
"""

from typing import Annotated, Any

from fastapi import APIRouter, Depends, status
from langgraph.checkpoint.base import BaseCheckpointSaver

from app.config import get_settings
from app.deps import CurrentUserId, Db, PlatformLlm, UserLlmFactory
from app.learn.checkpoint import get_checkpointer
from app.learn.demo import DemoTutor
from app.learn.passages import DocumentPassages
from app.learn.tutor import LLMTutor
from app.models import (
    LearnAnswer,
    LearnOverview,
    LearnPreference,
    LearnRound,
    LearnRoundCreate,
    LearnSectionDetail,
    Resp,
    error_response_doc,
    ok,
)
from app.services import learn as service
from app.services import learn_overview

router = APIRouter(tags=["learn"])


def get_learning(
    user_id: CurrentUserId,
    platform: PlatformLlm,
    factory: UserLlmFactory,
    checkpointer: Annotated[BaseCheckpointSaver[str], Depends(get_checkpointer)],
) -> service.Learning:
    """真的实现: 原文按章节取, 出题批改调模型. 测试里用 dependency_overrides 整个换掉.

    开发环境的 e2e 测试用户用演示版 (不调模型, 结果固定), 见 app/learn/demo.py.
    """
    demo = get_settings().is_demo_user(user_id)
    return service.Learning(
        checkpointer=checkpointer,
        platform=platform,
        factory=factory,
        passages=DocumentPassages,
        tutor=(lambda gateway, on_usage: DemoTutor()) if demo else LLMTutor,
        demo=demo,
    )


Learning = Annotated[service.Learning, Depends(get_learning)]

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
        429: error_response_doc("今天免费的学习轮数用完了"),
        502: error_response_doc("模型出题的输出用不了, 可以重试"),
        503: error_response_doc("服务器没有配置模型"),
    },
)
async def start_round(
    kb_id: str, payload: LearnRoundCreate, db: Db, user_id: CurrentUserId, learning: Learning
) -> Resp[LearnRound]:
    return ok(await service.start_round(db, learning, user_id, kb_id, payload))


@router.post(
    "/learn/rounds/{round_id}/answer",
    responses={
        **_ROUND_ERRORS,
        409: error_response_doc("交的不是正在等的那一步 (details.index, details.follow_up)"),
    },
)
async def answer(
    round_id: str, payload: LearnAnswer, db: Db, user_id: CurrentUserId, learning: Learning
) -> Resp[LearnRound]:
    return ok(await service.answer(db, learning, user_id, round_id, payload))


@router.get("/learn/rounds/{round_id}", responses=_ROUND_ERRORS)
async def get_round(
    round_id: str, db: Db, user_id: CurrentUserId, learning: Learning
) -> Resp[LearnRound]:
    return ok(await service.get_round(db, learning, user_id, round_id))


@router.get(
    "/knowledge-bases/{kb_id}/learn",
    responses={404: error_response_doc("知识库不存在或没有权限")},
)
async def get_overview(kb_id: str, db: Db, user_id: CurrentUserId) -> Resp[LearnOverview]:
    """Learn 标签打开时: 文档 → 节 (带这个人的掌握程度), 没做完的一轮."""
    return ok(await learn_overview.overview(db, user_id, kb_id))


@router.get(
    "/knowledge-bases/{kb_id}/learn/sections/{section_id}",
    responses={404: error_response_doc("知识库或这一节不存在")},
)
async def get_section(
    kb_id: str, section_id: str, db: Db, user_id: CurrentUserId
) -> Resp[LearnSectionDetail]:
    """章节抽屉: 这一节的状态 + 这个人在这一节答过的题."""
    return ok(await learn_overview.section_detail(db, user_id, kb_id, section_id))


@router.put(
    "/knowledge-bases/{kb_id}/learn/preference",
    responses={404: error_response_doc("知识库不存在或没有权限")},
)
async def save_preference(
    kb_id: str, payload: LearnPreference, db: Db, user_id: CurrentUserId
) -> Resp[LearnPreference]:
    """这个知识库的题型设置 (每个人各一份), 从下一轮开始生效."""
    await learn_overview.save_preference(db, user_id, kb_id, payload.preference)
    return ok(payload)
