"""按样卷出题的接口 (docs/ideas/learn/exam-from-sample.md). 由 learn/router.py 挂上, 和练习同一道门 (App 用户).

    POST /knowledge-bases/{kb_id}/exams/blueprint   读样卷的格式, 给用户确认
    POST /knowledge-bases/{kb_id}/exams             按蓝图出一整套卷子
    GET  /knowledge-bases/{kb_id}/exams             出过的卷子
    GET  /exams/{exam_id}                           一套卷子
    POST /exams/{exam_id}/submit                    交卷判分
"""

from typing import Annotated, Any

from fastapi import APIRouter, Depends, status

from app.core.config import get_settings
from app.core.schemas import Resp, error_response_doc, ok
from app.deps import CurrentUserId, Db, PlatformLlm, UserLlmFactory
from app.modules.learn.exams import service as exams
from app.modules.learn.exams.schemas import (
    Exam,
    ExamBlueprint,
    ExamBlueprintRequest,
    ExamCreate,
    ExamSubmit,
    ExamSummary,
)
from app.modules.learn.exams.writer import DemoExamWriter, LLMExamWriter
from app.modules.settings import api as llm_access

router = APIRouter()


def get_exam_deps(
    user_id: CurrentUserId, platform: PlatformLlm, factory: UserLlmFactory
) -> exams.ExamDeps:
    """和一轮练习的 get_learning 一样选模型 (e2e 测试用户用演示版, 在这里决定一次), 但不要存档器: 出卷没有中途状态."""
    demo = get_settings().is_demo_user(user_id)
    return exams.ExamDeps(
        platform=platform,
        factory=factory,
        demo=demo,
        writer=(lambda gateway, on_usage: DemoExamWriter()) if demo else LLMExamWriter,
    )


ExamDeps = Annotated[exams.ExamDeps, Depends(get_exam_deps)]


_EXAM_ERRORS: dict[int | str, dict[str, Any]] = {
    404: error_response_doc("卷子不存在或不是你的"),
    502: error_response_doc("模型的输出用不了, 可以重试"),
}


@router.post(
    "/knowledge-bases/{kb_id}/exams/blueprint",
    responses={
        404: error_response_doc("知识库不存在或没有权限"),
        409: error_response_doc("样卷不是这个知识库里处理好的文档"),
        502: error_response_doc("模型读出来的格式用不了, 可以重试"),
        503: error_response_doc("服务器没有配置模型"),
    },
)
async def read_exam_blueprint(
    kb_id: str, payload: ExamBlueprintRequest, db: Db, user_id: CurrentUserId, deps: ExamDeps
) -> Resp[ExamBlueprint]:
    """读样卷的格式 (几部分、题型、几道、分值、时间), 给用户确认. 不扣次数."""
    async with llm_access.hold_answer_slot(db, user_id):  # 要等模型: 占一个同时在出的名额
        return ok(await exams.read_blueprint(db, deps, user_id, kb_id, payload))


@router.post(
    "/knowledge-bases/{kb_id}/exams",
    status_code=status.HTTP_201_CREATED,
    responses={
        404: error_response_doc("知识库不存在或没有权限"),
        409: error_response_doc("没有可以出题的原文"),
        429: error_response_doc("今天免费的学习次数用完了 / 平台今天的预算用完了 / 同时在出的太多"),
        502: error_response_doc("模型出的题用不了, 可以重试"),
        503: error_response_doc("服务器没有配置模型"),
    },
)
async def create_exam(
    kb_id: str, payload: ExamCreate, db: Db, user_id: CurrentUserId, deps: ExamDeps
) -> Resp[Exam]:
    """按蓝图出一整套卷子. 扣一次学习的免费次数 (和开一轮练习一样)."""
    async with llm_access.hold_answer_slot(db, user_id):
        return ok(await exams.create(db, deps, user_id, kb_id, payload))


@router.get(
    "/knowledge-bases/{kb_id}/exams",
    responses={404: error_response_doc("知识库不存在或没有权限")},
)
async def list_exams(kb_id: str, db: Db, user_id: CurrentUserId) -> Resp[list[ExamSummary]]:
    """这个人在这个知识库里出过的卷子, 新的在前 (最多 20 套)."""
    return ok(await exams.list_for_kb(db, user_id, kb_id))


@router.get("/exams/{exam_id}", responses=_EXAM_ERRORS)
async def get_exam(exam_id: str, db: Db, user_id: CurrentUserId) -> Resp[Exam]:
    return ok(await exams.get(db, user_id, exam_id))


@router.post(
    "/exams/{exam_id}/submit",
    responses={**_EXAM_ERRORS, 409: error_response_doc("已经交过卷了")},
)
async def submit_exam(
    exam_id: str, payload: ExamSubmit, db: Db, user_id: CurrentUserId, deps: ExamDeps
) -> Resp[Exam]:
    """交卷判分: 客观题程序判, 简答题模型批改 (不扣次数). 批改失败时作答已经存下, 重交一次就行."""
    async with llm_access.hold_answer_slot(db, user_id):
        return ok(await exams.submit(db, deps, user_id, exam_id, payload))
