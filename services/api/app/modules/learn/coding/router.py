"""编程题的接口: 从编程资料出一道写函数的题, 用户的代码在沙箱里跑测试 (app/sandbox/). 由 learn/router.py 挂上.

    POST /knowledge-bases/{kb_id}/coding   出一道题
    GET  /coding/{exercise_id}             读一道题
    POST /coding/{exercise_id}/submit      交代码判分
"""

from typing import Annotated

from fastapi import APIRouter, Depends, status

from app.core.config import get_settings
from app.core.schemas import Resp, error_response_doc, ok
from app.deps import CurrentUserId, Db, PlatformLlm, UserLlmFactory
from app.modules.learn.coding import service as coding
from app.modules.learn.coding.schemas import (
    CodingCreate,
    CodingExercise,
    CodingResult,
    CodingSubmit,
)
from app.modules.learn.coding.writer import DemoCodingWriter, LLMCodingWriter
from app.modules.settings import api as llm_access
from app.sandbox import CodeRunner, get_runner

router = APIRouter()


def get_coding_deps(
    user_id: CurrentUserId,
    platform: PlatformLlm,
    factory: UserLlmFactory,
    runner: Annotated[CodeRunner, Depends(get_runner)],
) -> coding.CodingDeps:
    """开发环境的 e2e 测试用户用演示版出题器 (不调模型, 结果固定, 不扣次数): 在这里决定一次, 服务里不再判断."""
    demo = get_settings().is_demo_user(user_id)
    return coding.CodingDeps(
        platform=platform,
        factory=factory,
        runner=runner,
        demo=demo,
        writer=(lambda gateway, on_usage: DemoCodingWriter()) if demo else LLMCodingWriter,
    )


CodingDeps = Annotated[coding.CodingDeps, Depends(get_coding_deps)]


@router.post(
    "/knowledge-bases/{kb_id}/coding",
    status_code=status.HTTP_201_CREATED,
    responses={
        404: error_response_doc("知识库不存在或没有权限"),
        409: error_response_doc("没有可以出题的节, 或者这一节不是编程内容"),
        429: error_response_doc("今天免费的学习次数用完了 / 平台今天的预算用完了 / 同时在出的太多"),
        502: error_response_doc("模型出的题不合格 (参考答案没通过自己的测试), 可以重试"),
        503: error_response_doc("服务器不能运行代码, 或者没有配置模型"),
    },
)
async def create_coding(
    kb_id: str, payload: CodingCreate, db: Db, user_id: CurrentUserId, deps: CodingDeps
) -> Resp[CodingExercise]:
    """出一道编程题. 参考答案先在沙箱里跑通自己的测试才算合格. 扣一次学习的免费次数."""
    async with llm_access.hold_answer_slot(db, user_id):  # 要等模型: 占一个同时在出的名额
        return ok(await coding.create(db, deps, user_id, kb_id, payload.section_id))


@router.get("/coding/{exercise_id}", responses={404: error_response_doc("题目不存在或不是你的")})
async def get_coding(exercise_id: str, db: Db, user_id: CurrentUserId) -> Resp[CodingExercise]:
    return ok(await coding.get(db, user_id, exercise_id))


@router.post(
    "/coding/{exercise_id}/submit",
    responses={
        404: error_response_doc("题目不存在或不是你的"),
        503: error_response_doc("服务器不能运行代码"),
    },
)
async def submit_coding(
    exercise_id: str, payload: CodingSubmit, db: Db, user_id: CurrentUserId, deps: CodingDeps
) -> Resp[CodingResult]:
    """交代码: 在沙箱里跑全部测试. 前两条给看输入和结果, 其余只说过没过; 没全过附一句提示."""
    return ok(await coding.submit(db, deps, user_id, exercise_id, payload.code))
