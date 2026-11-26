"""间隔重复复习的请求 / 响应模型 (docs/ideas/agent/learner-agent.md 第 3 项)."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

from app.modules.learn.schemas import LearnSource

ReviewRating = Literal["again", "hard", "good", "easy"]


class ReviewCard(BaseModel):
    """一张复习卡片 = 以前答过的一道题 (完整快照). answer: 选择题是正确选项的下标, 其他是要点 / 背面."""

    id: str
    kind: Literal["choice", "explain", "card"]
    prompt: str
    choices: list[str] | None = None
    answer: int | str
    explanation: str = ""
    sources: list[LearnSource] = Field(default_factory=list)
    takeaway: str = ""
    reps: int = 0  # 复习过几次 (含第一次在练习里答的)


class ReviewDeck(BaseModel):
    """这个知识库现在到期的卡 (最多 20 张, 最早到期的在前); due_total 是一共到期多少张."""

    due_total: int
    cards: list[ReviewCard]


class ReviewAnswer(BaseModel):
    """复习一张: 选择题传 choice (按对错评分, rating 不看); 闪卡 / 用自己的话讲传自己评的 rating."""

    rating: ReviewRating = "good"
    choice: int | None = None


class ReviewOutcome(BaseModel):
    right: bool | None = None  # 选择题才有
    rating: ReviewRating
    next_due: datetime
