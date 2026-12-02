"""章节的软状态: 从作答记录算出来, 不存.

(docs/ideas/agent/learn-graph.md 第七节第 4 条: 只存作答记录, 读的时候再算.)

五档, 只看这一节最近的一轮 (和前端 packages/core/src/learn/model.ts 的说明一致):
    new       一次都没练过
    learning  最近一轮还没做完 (正在学: 首页 / 目录上是 Continue)
    review    最近一轮做完了, 这一节的正确率不到 60% (不及格: Needs review)
    familiar  最近一轮做完了, 正确率 60% 及以上但没全对; 或者全对但题太少 (不到 5 道)
    star      最近一轮做完了, 这一节全对, 而且至少 5 道题 ("Mastered")

"一轮" 按 round_id 分. 正确率按这一轮里这一节的题算: 练一节时一轮 10 道都出自它;
混合练习里每节只有一两道, 答对 1 道就是 100%, 所以已掌握要求至少 5 道 (混合练习里最多到 familiar).
"做完" 看这一轮的索引卡 (learn_rounds.status); 索引卡过期删掉了的老轮次当作做完了.
以后要改规则, 只改这里, 不用动数据.
"""

from collections import Counter
from collections.abc import Collection, Iterable
from datetime import datetime
from typing import Literal, TypedDict

SectionState = Literal["new", "learning", "review", "familiar", "star"]
Graded = Literal["review", "familiar", "star"]  # 做完一轮之后的三档

PASS_RATE = 0.6  # 及格线: 低于它是 review
STAR_MIN_QUESTIONS = 5  # 已掌握至少要这么多道题都对


class Answer(TypedDict):
    round_id: str
    right: bool
    answered_at: datetime


def section_state(answers: Iterable[Answer], unfinished: Collection[str] = ()) -> SectionState:
    """一节的所有作答记录 (顺序不限) → 软状态. unfinished: 还没做完的轮次的 id"""
    # 按轮次: 这一轮最后答的时间, 答对几道, 一共几道
    last: dict[str, datetime] = {}
    right: Counter[str] = Counter()
    total: Counter[str] = Counter()
    for a in answers:
        rid = a["round_id"]
        last[rid] = max(last.get(rid, a["answered_at"]), a["answered_at"])
        right[rid] += a["right"]
        total[rid] += 1
    if not last:
        return "new"
    round_id = max(last, key=lambda rid: last[rid])
    if round_id in unfinished:
        return "learning"
    return graded(right[round_id], total[round_id])


def graded(right: int, total: int) -> Graded:
    """做完的一轮里这一节对了 right / total 道 → review / familiar / star (一轮结束的收获也用它)"""
    if total and right == total >= STAR_MIN_QUESTIONS:
        return "star"
    if total and right / total >= PASS_RATE:
        return "familiar"
    return "review"
