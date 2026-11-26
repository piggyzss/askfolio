"""记忆的接口数据结构."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

# 三类记忆 (每条一句话):
#   weak_point  薄弱点: 反复错的地方 (情景 / 事实)
#   preference  偏好: 怎么讲、怎么练更合这个人的意 (程序记忆)
#   goal        目标和背景: 在准备什么、这个知识库拿来干什么 (语义记忆)
MemoryKind = Literal["weak_point", "preference", "goal"]


class Memory(BaseModel):
    id: str
    kind: MemoryKind
    text: str
    kb_id: str | None = None  # 只和某个知识库有关; None = 全局 (比如「讲解要简短」)
    created_at: datetime
    updated_at: datetime
    last_used_at: datetime | None = None


class MemoryUpdate(BaseModel):
    text: str = Field(min_length=1, max_length=200)


class MemorySettings(BaseModel):
    """enabled: 总开关. 关了就不再记、也不再用 (已有的保留, 由用户决定删不删).
    last_consolidated_at: 上次整理到什么时候 (这之后的作答和提问下次整理)."""

    enabled: bool = True
    last_consolidated_at: datetime | None = None


class MemorySettingsUpdate(BaseModel):
    enabled: bool
