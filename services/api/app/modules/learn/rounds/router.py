"""一轮练习的接口: 开一轮, 交答案, 读一轮的当前状态, 语音作答的纠错.

    POST /knowledge-bases/{kb_id}/learn/rounds   开一轮, 返回第 1 题 (level=report: 从学习报告开的自适应一轮)
    POST /learn/rounds/{round_id}/answer         交答案, 返回批改 + 下一题 / 追问 / 讲解 / 收获
    GET  /learn/rounds/{round_id}                当前状态 (刷新页面, Continue; 自适应时后台还在准备下一步也读这个)
    POST /learn/rounds/{round_id}/dictation      语音作答说完后, 对照题目和原文改掉听错的字

由 learn/router.py 挂上 (那里统一加 "只给 App 用户" 的门).
每个请求现搭一张图 (很快, 只是把节点和边登记一下), 装上存档器和 "取原文 / 出题批改" 的实现.
"""

from typing import Annotated, Any

from fastapi import APIRouter, Depends, status
from langgraph.checkpoint.base import BaseCheckpointSaver

from app.core.config import get_settings
from app.core.schemas import Resp, error_response_doc, ok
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
