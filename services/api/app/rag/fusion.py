"""融合: 把几路检索的排名合成一个. 纯函数.

RRF (Reciprocal Rank Fusion, 倒数排名融合): 每一路里排第 r 名, 记 1 / (k + r) 分, 各路相加.

为什么用排名而不用分数:
  向量的分数是余弦相似度 (0.6-0.8), BM25 的分数是 0 到十几, 两种分数不在一个尺度上,
  直接相加, 谁的数大谁说了算. 排名没有尺度问题: 第 1 名就是第 1 名.
  k (通常取 60) 让排名靠前的差距不至于太大: 第 1 名 1/61, 第 2 名 1/62, 差得不多 -
  一路排第 1, 另一路没出现的, 不一定赢过两路都排第 3 的.
  "两边都觉得不错" 比 "一边觉得特别好" 更可信.
"""

from collections.abc import Hashable, Sequence

K = 60


# RRF 的规则是：在某一路里排第 r 名，就得 1 / (60 + r) 分，两路的分数相加
# RRF 的思路：两路都觉得不错，比一路觉得特别好更可信
def rrf[T: Hashable](rankings: Sequence[Sequence[T]], *, k: int = K) -> list[T]:
    """几路排名 (每路按相关度从高到低) → 融合后的一个排名. 分数一样时, 先出现的在前."""
    scores: dict[T, float] = {}
    # rankings 是两个列表，每个列表已经按相关度从高到低排好，里面只有键，没有分数
    # rankings = [
    #     [A, B, C],   # 第 0 个元素：向量检索的结果（按相似度从高到低）
    #     [D, A],      # 第 1 个元素：关键词检索的结果（按 BM25 从高到低）
    # ]
    for ranking in rankings:
        for rank, item in enumerate(ranking, start=1):
            scores[item] = scores.get(item, 0.0) + 1 / (k + rank)
    # sorted 是稳定的: 分数相同时保持第一次出现的顺序 (dict 按插入顺序)
    return sorted(scores, key=lambda item: scores[item], reverse=True)
