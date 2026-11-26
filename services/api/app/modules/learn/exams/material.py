"""出卷用的原文 (纯函数): 给每部分挑几节, 以及一节原文 → 题目的出处. 取原文 (读库) 在 service._material."""

import math
import random
from dataclasses import dataclass

from app.core.db import MongoDoc

PASSAGE_MAX_CHARS = 3000  # 一节太长只取开头: 一部分最多 4 节, 提示词不至于太长
MIN_PASSAGE_CHARS = 80  # 太短的节 (只有一个标题) 出不了题


@dataclass(frozen=True)
class Passage:
    doc_id: str
    filename: str
    title: str
    start: int
    end: int
    text: str


def pick(pool: list[Passage], counts: list[int], rng: random.Random) -> list[list[Passage]]:
    """给每部分挑几节: 每 2 道题一节, 最多 4 节. 洗一次牌按顺序发, 各部分尽量不重复 (节不够时才重复)."""
    order = pool[:]
    rng.shuffle(order)
    picks, i = [], 0
    for count in counts:
        k = min(len(order), 4, max(1, math.ceil(count / 2)))
        picks.append([order[(i + j) % len(order)] for j in range(k)])
        i += k
    return picks


def source_of(p: Passage) -> MongoDoc:
    return {
        "name": p.filename,
        "before": "",
        "highlight": p.title or p.text[:80],
        "after": "",
        "doc_id": p.doc_id,
        "char_start": p.start,
        "char_end": p.end,
    }
