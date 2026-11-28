"""「关于你」的请求 / 响应模型和选项.

选项是固定的几个英文键, 界面上的中英文在 packages/core 的 locales (learnerProfile); 给模型看的英文说法在 service.py.
细分 (detail) 必须属于所选的身份 (DETAILS): 不对时请求校验就失败 (422 VALIDATION_FAILED).
"""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, model_validator

Role = Literal["student", "worker", "explorer"]
Detail = Literal[
    # 学生: 哪个阶段
    "middle_school",
    "high_school",
    "university",
    "graduate",
    # 上班族: 做什么的
    "developer",
    "designer",
    "product",
    "finance",
    "teacher",
    "healthcare",
    # 自学探索者: 对什么感兴趣
    "programming",
    "languages",
    "design",
    "business",
    "humanities",
    # 上班族和自学探索者都有
    "other",
]
Purpose = Literal["exam", "interview", "learn", "work"]

DETAILS: dict[Role, tuple[Detail, ...]] = {
    "student": ("middle_school", "high_school", "university", "graduate"),
    "worker": ("developer", "designer", "product", "finance", "teacher", "healthcare", "other"),
    "explorer": ("programming", "languages", "design", "business", "humanities", "other"),
}


class LearnerProfile(BaseModel):
    """answered: 回答过或跳过过 (两个客户端据此决定还要不要弹「先认识一下你」). 都没选 = 跳过了."""

    role: Role | None = None
    detail: Detail | None = None
    uses: list[Purpose] = Field(default_factory=list)
    answered: bool = False
    updated_at: datetime | None = None


class LearnerProfileUpdate(BaseModel):
    """整份替换. 全空 = 跳过 (以后不再弹, 设置里随时能改)."""

    role: Role | None = None
    detail: Detail | None = None
    uses: list[Purpose] = Field(default_factory=list, max_length=4)

    @model_validator(mode="after")
    def _detail_fits_role(self) -> "LearnerProfileUpdate":
        if self.detail is not None and (self.role is None or self.detail not in DETAILS[self.role]):
            raise ValueError("detail is not an option for this role")
        return self
