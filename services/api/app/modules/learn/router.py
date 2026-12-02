"""学习接口的总入口: 总览, 章节, 题型偏好, 学习报告; 再把四个子目录的接口挂在这里.

    GET  /knowledge-bases/{kb_id}/learn          总览: 文档 → 节 (掌握程度), 没做完的一轮
    GET  /knowledge-bases/{kb_id}/learn/sections/{section_id}   一节: 状态 + 答过的题
    PUT  /knowledge-bases/{kb_id}/learn/preference   题型 (旧接口, 现在改全局的学习设置; 手机 App 还在用)
    GET  /me/learn-settings                      学习设置: 题型 + 每轮几道题 + 追不追问 (每人一份)
    PUT  /me/learn-settings                      改学习设置 (只改传了的)
    POST /knowledge-bases/{kb_id}/learn/reports  生成一份学习报告
    GET  /knowledge-bases/{kb_id}/learn/reports/latest   最近一份学习报告
    GET  /me/learn/milestones/next               下一个数量类里程碑还差多少 (星星抽屉的「怎么多拿」)

    一轮练习 rounds/router.py, 按样卷出题 exams/router.py, 复习 review/router.py, 编程题 coding/router.py

网页版 (Next.js 那条路) 只开给 App 用户 (在手机 App 里登录过 = 买过 App), 见 require_app_user.
这道门加在这个 router 上, 挂进来的子目录接口也都经过它 (include_router 会带上这里的 dependencies).
"""

from fastapi import APIRouter, Depends, status

from app.core.errors import LearnRequiresAppError
from app.core.schemas import Resp, error_response_doc, ok
from app.deps import CurrentUserId, Db, FromApp, PlatformLlm
from app.modules.auth import api as auth
from app.modules.learn.coding import router as coding
from app.modules.learn.exams import router as exams
from app.modules.learn.review import router as review
from app.modules.learn.rounds import router as rounds
from app.modules.learn.rounds.schemas import LearnMilestoneNext
from app.modules.learn.schemas import (
    LearnOverview,
    LearnPreference,
    LearnReport,
    LearnReportCreate,
    LearnSectionDetail,
    LearnSettings,
    LearnSettingsUpdate,
)
from app.modules.learn.services import milestones as learn_milestones
from app.modules.learn.services import overview as learn_overview
from app.modules.learn.services import report as learn_report


async def require_app_user(db: Db, user_id: CurrentUserId, from_app: FromApp) -> None:
    """Learn 只给 App 用户 (docs/ideas/account/app-unlock-qr-login.md).

    放行的规则 (App 用户 / 请求来自 App / 开发环境的 e2e 用户) 在 auth 模块,
    和连接 AI 工具那道门同一个口径 (auth/services/app_access.py).
    """
    if await auth.app_unlocked(db, user_id, from_app=from_app):
        return
    raise LearnRequiresAppError("Learn on the web is for app users; sign in once in the app")


router = APIRouter(
    tags=["learn"],
    dependencies=[Depends(require_app_user)],
    responses={403: error_response_doc("网页版的 Learn 只给在手机 App 里登录过的用户")},
)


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
    """题型设置, 从下一轮开始生效. 以前按知识库各存一份, 现在改的是全局的学习设置 (kb_id 只用来查权限)."""
    await learn_overview.save_preference(db, user_id, kb_id, payload.preference)
    return ok(payload)


@router.post(
    "/knowledge-bases/{kb_id}/learn/reports",
    status_code=status.HTTP_201_CREATED,
    responses={404: error_response_doc("知识库不存在或没有权限")},
)
async def create_report(
    kb_id: str, payload: LearnReportCreate, db: Db, user_id: CurrentUserId, platform: PlatformLlm
) -> Resp[LearnReport]:
    """生成一份学习报告 (手动点的).

    数字由程序算, 点评由平台模型写 (不扣免费回答次数), 存一份快照.
    """
    report = await learn_report.generate(
        db, user_id, kb_id, locale=payload.locale, gateway=platform
    )
    return ok(report)


@router.get(
    "/knowledge-bases/{kb_id}/learn/reports/latest",
    responses={404: error_response_doc("知识库不存在或没有权限")},
)
async def latest_report(kb_id: str, db: Db, user_id: CurrentUserId) -> Resp[LearnReport | None]:
    """最近一份学习报告; 还没生成过是 null."""
    return ok(await learn_report.latest(db, user_id, kb_id))


for sub in (rounds, exams, review, coding):
    router.include_router(sub.router)


# 学习设置不加 App 用户那道门: 设置页对所有登录的人都一样 (网页用户还没解锁 Learn 也能先看到)
settings_router = APIRouter(prefix="/me/learn-settings", tags=["learn"])


@settings_router.get("")
async def get_learn_settings(db: Db, user_id: CurrentUserId) -> Resp[LearnSettings]:
    """学习设置: 题型 + 每轮几道题. 没设过是 auto + 10."""
    return ok(await learn_overview.settings(db, user_id))


@settings_router.put("")
async def save_learn_settings(
    payload: LearnSettingsUpdate, db: Db, user_id: CurrentUserId
) -> Resp[LearnSettings]:
    """改学习设置 (只改传了的), 从下一轮开始生效. 返回改完的全部."""
    return ok(await learn_overview.save_settings(db, user_id, payload))


@router.get("/me/learn/milestones/next")
async def get_next_milestones(db: Db, user_id: CurrentUserId) -> Resp[list[LearnMilestoneNext]]:
    """星星抽屉的「怎么多拿」: 答满下一档题数、练满下一档天数, 现在到哪了、到了送几颗."""
    return ok(await learn_milestones.upcoming(db, user_id))
