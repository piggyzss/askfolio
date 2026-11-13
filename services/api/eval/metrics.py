"""评测指标: 纯函数, 不碰数据库, 不调模型 (tests/test_eval_metrics.py 单独测它们).

"命中" 的判定都落在字符区间上 -
这正是 Day 5 定下的约束 text == 原文[char_start:char_end] 的又一个用处:
标准答案是原文里的一句话 (一个区间), 检索结果是父块 (也是区间), 比较两个区间就知道找没找到.
"""

import re
from collections.abc import Sequence
from dataclasses import dataclass


@dataclass(frozen=True)
class Span:
    """原文里的一段: 哪份文档的 [start, end)."""

    doc: str
    start: int
    end: int


def covers(passage: Span, gold: Span) -> bool:
    """这一段是不是包含了标准答案: 同一份文档, 而且盖住答案的至少一半.

    不要求整句都在里面: 答案那句话偶尔正好被父块的边界切开, 一半在这块, 一半在下一块,
    这时模型读到的半句通常也够用了; 要求整句会把这种情况误判成 "没找到".
    """
    if passage.doc != gold.doc:
        return False
    overlap = min(passage.end, gold.end) - max(passage.start, gold.start)
    return overlap * 2 >= gold.end - gold.start


def first_hit_rank(ranked: Sequence[Span], gold: Span) -> int | None:
    """按分数排好的检索结果里, 第一个包含答案的排第几 (从 1 开始). 都没有: None."""
    for i, passage in enumerate(ranked, start=1):
        if covers(passage, gold):
            return i
    return None


def recall_at(ranks: Sequence[int | None], k: int) -> float:
    """Recall@K: 前 K 个结果里找到答案的问题占多少. "找到了没有" 的指标."""
    return sum(1 for r in ranks if r is not None and r <= k) / len(ranks)


def mrr(ranks: Sequence[int | None]) -> float:
    """平均倒数排名: 答案排第 1 记 1 分, 第 2 记 0.5 ... 没找到记 0. 同样找到了, 排得越前分越高."""
    return sum(1 / r for r in ranks if r is not None) / len(ranks)


def threshold_accuracy(
    answerable: Sequence[float], unanswerable: Sequence[float], t: float
) -> float:
    """阈值 t 下, 判断 "该不该答" 的准确率.

    answerable / unanswerable: 每个问题检索结果的最高分.
    有答案的问题最高分 >= t 才算对 (段落会送给模型),
    没答案的问题最高分 < t 才算对 (什么都不送, 模型直接说没找到).
    """
    right = sum(1 for s in answerable if s >= t) + sum(1 for s in unanswerable if s < t)
    return right / (len(answerable) + len(unanswerable))


def best_threshold(
    answerable: Sequence[float], unanswerable: Sequence[float], candidates: Sequence[float]
) -> float:
    """准确率最高的阈值; 一样高时取中间那个 (离两边的分数都最远, 换数据后最稳)."""
    scores = [threshold_accuracy(answerable, unanswerable, t) for t in candidates]
    best = max(scores)
    tied = [t for t, s in zip(candidates, scores, strict=True) if s == best]
    return tied[len(tied) // 2]


_CITE = re.compile(r"\[(\d{1,2})\]")


def cited_numbers(answer: str) -> list[int]:
    """回答里引用到的编号, 按第一次出现的顺序 (评测只看有没有标, 不管是不是在代码块里)."""
    return list(dict.fromkeys(int(n) for n in _CITE.findall(answer)))


def citation_correct(answer: str, sources: Sequence[Span], gold: Span) -> bool:
    """引用准确: 回答引用了至少一段, 而且引用的段落里有一段包含答案.

    sources[i] 是编号 i + 1 的段落. 这是 "出处对不对" 的近似: 不逐句核对每个论断,
    只看模型说 "依据在这里" 的地方, 是不是真的有答案.
    """
    cited = [sources[n - 1] for n in cited_numbers(answer) if 1 <= n <= len(sources)]
    return any(covers(s, gold) for s in cited)


# 回答里明确说 "没找到" 的说法 (中英文).
# 系统提示词要求: 找不到就直说, 有相关内容可以用一句话提一下 (可以带引用),
# 所以 "拒答" 不能用 "有没有引用" 判断 - 说了 "没找到", 再顺带提一句文档里讲了什么, 也是正确的拒答
_REFUSAL = re.compile(
    r"没有找到|没找到|找不到|无法(?:在|从)?[^。]{0,20}找到"
    r"|没有(?:提到|提及|涉及|相关)|未(?:提及|提到|涉及)"
    r"|(?:couldn't|could not|cannot|can't|did not|didn't) find"
    r"|no information|not (?:mentioned|covered)",
    re.IGNORECASE,
)


def is_refusal(answer: str) -> bool:
    """回答是不是在说 "文档里没有": 明确说了没找到, 或者根本没用任何段落 (没有引用)."""
    return bool(_REFUSAL.search(answer)) or not cited_numbers(answer)
