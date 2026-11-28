"""「关于你」: 读、存, 以及写成给模型看的一段话.

给模型看的是一段很短的英文 (for_prompt), 放进**系统提示词**:
  - 它描述「这个人一直是谁」, 每次调用都一样 —— 和每次不同的用户消息分开, 同一个人的多次调用能命中提示词缓存;
  - 选项都是固定的键, 写进去的是我们自己的英文, 不是用户打的字, 没有注入的问题.
只当「倾向」用: 提示词里写「按这个挑例子、深浅和题型」, 不写「学生请讲简单点」这种规则 (见 docs/ideas/learn/learner-profile.md).
"""

from datetime import UTC, datetime

from app.core.db import Database
from app.modules.learner_profile import repository as repo
from app.modules.learner_profile.schemas import (
    LearnerProfile,
    LearnerProfileUpdate,
    Purpose,
)

# 给模型看的英文说法
_ROLE = {
    "student": "a student",
    "worker": "a working professional",
    "explorer": "a self-directed learner",
}
_DETAIL = {
    "middle_school": "in middle school",
    "high_school": "in high school",
    "university": "at university",
    "graduate": "in graduate school",
    "developer": "working as a software developer",
    "designer": "working as a designer",
    "product": "working in product management",
    "finance": "working in finance",
    "teacher": "working as a teacher",
    "healthcare": "working in healthcare",
    "programming": "interested in programming",
    "languages": "interested in languages",
    "design": "interested in design",
    "business": "interested in business",
    "humanities": "interested in the humanities and history",
}
_PURPOSE = {
    "exam": "preparing for an exam",
    "interview": "preparing for job interviews",
    "learn": "learning something new",
    "work": "looking things up for work",
}


async def get(db: Database, user_id: str) -> LearnerProfile:
    doc = await repo.get(db, user_id)
    if doc is None:
        return LearnerProfile()
    return LearnerProfile(
        role=doc.get("role"),
        detail=doc.get("detail"),
        uses=doc.get("uses") or [],
        answered=True,
        updated_at=doc.get("updated_at"),
    )


async def save(db: Database, user_id: str, payload: LearnerProfileUpdate) -> LearnerProfile:
    uses = list(dict.fromkeys(payload.uses))  # 去重, 保持顺序 (第一项是新建知识库的默认用途)
    await repo.save(
        db,
        user_id,
        {"role": payload.role, "detail": payload.detail, "uses": uses},
        datetime.now(UTC),
    )
    return await get(db, user_id)


def describe(profile: LearnerProfile, purpose: Purpose | None) -> str:
    """一段给模型看的英文; 什么都没选时是空字符串 (调用方就不放这一段).

    purpose: 这个知识库的用途 (建知识库时选的); 没有就用「关于你」里的用途.
    """
    who = ""
    if profile.role:
        who = f"The learner is {_ROLE[profile.role]}"
        if profile.detail and profile.detail != "other":
            who += f", {_DETAIL[profile.detail]}"
        who += "."
    goal = ""
    if purpose:
        goal = f"They use this knowledge base for {_PURPOSE[purpose]}."
    elif profile.uses:
        goal = "They mainly use the app for " + ", ".join(_PURPOSE[u] for u in profile.uses) + "."
    return " ".join(part for part in (who, goal) if part)


async def for_prompt(db: Database, user_id: str, purpose: Purpose | None = None) -> str:
    return describe(await get(db, user_id), purpose)
