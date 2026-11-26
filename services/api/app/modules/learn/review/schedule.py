"""FSRS 排期 (纯函数, 包一层 py-fsrs). 通用知识见 docs/learning/learn/spaced-repetition.md.

FSRS 给每张卡记三个数:
  difficulty    难度 (1–10): 这张卡对这个人有多难
  stability     稳定性 (天): 记忆能保持多久 (可提取率从 100% 掉到 90% 要多少天)
  retrievability 可提取率: 现在还记得的概率, 由 stability 和距上次复习的天数算出来
每复习一次, 按评分 (忘了 / 有点难 / 记得 / 很简单) 更新难度和稳定性, 再算出下次到期时间:
可提取率降到 desired_retention (默认 90%) 的那一天.

评分怎么来 (rating_for):
  第一次在一轮练习里作答: 答错 → Again; 追问以后才答对 → Hard; 直接答对 → Good
  复习页: 选择题按对错 (对 → Good, 错 → Again); 闪卡和「用自己的话讲」由用户自己评四档
"""

from datetime import datetime
from typing import Any, Literal, cast

from fsrs import Card, Rating, Scheduler
from fsrs.card import CardDict

RatingName = Literal["again", "hard", "good", "easy"]

_RATINGS: dict[RatingName, Rating] = {
    "again": Rating.Again,
    "hard": Rating.Hard,
    "good": Rating.Good,
    "easy": Rating.Easy,
}

# 一个排期器就够: 参数是 FSRS 的默认值 (在大量 Anki 复习数据上训练出来的), 以后可以按用户自己的记录再优化
_scheduler = Scheduler(desired_retention=0.9)


def rating_for(right: bool, followed_up: bool) -> RatingName:
    if not right:
        return "again"
    return "hard" if followed_up else "good"


def first(rating: RatingName, now: datetime) -> dict[str, Any]:
    """新卡片: 在 now 这一刻按 rating 复习了第一次 (就是在一轮练习里答的那一次)."""
    return review(cast(dict[str, Any], Card(due=now).to_dict()), rating, now)


def review(state: dict[str, Any], rating: RatingName, now: datetime) -> dict[str, Any]:
    """复习一次后的新状态 (to_dict 的格式, 里面的 due 是下次到期的时间, ISO 字符串)."""
    card, _log = _scheduler.review_card(
        Card.from_dict(cast(CardDict, state)), _RATINGS[rating], now
    )
    return cast(dict[str, Any], card.to_dict())


def due_of(state: dict[str, Any]) -> datetime:
    return datetime.fromisoformat(state["due"])
