"""检索的排序: 候选子块 → 送给 composer 的命中 (Hit). 纯函数.

    向量候选 ─┐
              ├─ ① 门槛 (阈值) ─ ② 融合 (hybrid 时) ─ ③ 重排 (配了时) ─ ④ 取前 top_k ─▶ Hit[]
    关键词候选 ┘

③ 要调外部模型, 由 documents/services/retrieval.py 来调; 这里只负责 "拿到重排分数以后怎么排" (reorder).

① 门槛: 拒答的第一道关, 两种做法 (config.retrieval_min_score_scope):
     chunk     每个子块单独和阈值比, 低于的不要
     question  只看最高分: 最高分都没到阈值 = 文档里没有, 一个都不要; 到了就全部放行, 不再逐块筛
   门槛只看**向量分数**: 余弦相似度有稳定的尺度 (阈值是校准过的), BM25 分数和重排分数都没有.
② 融合: 向量和关键词两路排名用 RRF 合成一个 (fusion.py)
④ 交给 composer: 它按 Hit.score 决定先装哪个父块. 融合, 重排之后分数的尺度各不相同,
   所以这里给的是**按名次换算的分数** (第 1 名 1, 第 2 名 1/2 ...):
   composer 只关心先后, 不关心绝对值.
   只用向量时, 名次和分数的先后一致, 结果和直接用余弦分数完全一样.
"""

from collections.abc import Sequence
from dataclasses import dataclass
from typing import Literal

from app.rag.composer import Hit
from app.rag.fusion import rrf

Scope = Literal["chunk", "question"]
Mode = Literal["vector", "hybrid"]


@dataclass(frozen=True)
class Candidate:
    """一个候选子块. score 是产生它的那一路的分数 (向量: 余弦相似度; 关键词: BM25)."""

    doc_id: str
    seq: int  # 子块序号
    parent_seq: int
    text: str
    score: float

    @property
    def key(self) -> tuple[str, int]:
        return (self.doc_id, self.seq)

# 门槛 passes_gate - 拒答的第一道关
def passes_gate(
    vector: Sequence[Candidate], *, min_score: float, scope: Scope, exact_match: bool = False
) -> list[Candidate]:
    """① 门槛. 返回通过的向量候选 (按分数从高到低); question 模式下要么全过, 要么一个不剩.

    exact_match: 问题里的标识符 (错误码, 配置名...) 在知识库里原样出现了 (keyword.identifiers).
    这时两种模式都把向量候选全部放行, 不看阈值: "5030301 是什么意思" 这种问题,
    向量只看出 "在问某个编号", 分数偏低; 但知识库里确实有 5030301, 文档里显然有答案.
    """
    if exact_match:
        return list(vector)
    # chunk 模式 - 每个候选单独和 0.6 比，留下不低于 0.6 的
    if scope == "chunk":
        return [c for c in vector if c.score >= min_score]
    # question 模式 - 只看第一名 vector[0] 的分数，不低于 0.6 就全部放行，低于 0.6 一个都不留返回空列表
    return list(vector) if vector and vector[0].score >= min_score else []

# 融合 fuse - 两路候选按 RRF（倒数排名融合）把向量和关键词两个排名合成一个
# RRF 只看名次、不看分数，所以两路分数尺度不同也能合并
def fuse(vector: Sequence[Candidate], keyword: Sequence[Candidate]) -> list[Candidate]:
    """② 两路候选按 RRF 融合成一个排名. 同一个子块两路都有时, 留向量那一份. """
    # key 是 (doc_id, seq)，用来唯一标识一个子块
    by_key = {c.key: c for c in keyword}
    by_key.update({c.key: c for c in vector})
    # 只用键排名次 - 把两路各自的键列表交给 rrf，拿回融合后的顺序
    order = rrf([[c.key for c in vector], [c.key for c in keyword]])
    # 按新顺序查表，把键换回完整的候选对象
    return [by_key[k] for k in order]

# 重排之前的排名，做两件事：门槛和融合
def first_stage(
    vector: Sequence[Candidate],
    keyword: Sequence[Candidate],
    *,
    mode: Mode,
    scope: Scope,
    min_score: float,
    exact_match: bool = False,
) -> list[Candidate]:
    """①②: 重排之前的排名. 门槛没过 (文档里没有) 时是空的, 关键词那一路也不要."""
    passed = passes_gate(vector, min_score=min_score, scope=scope, exact_match=exact_match)
    if not passed:
        return []
    return fuse(passed, keyword) if mode == "hybrid" else passed


def reorder(ranked: Sequence[Candidate], scores: Sequence[float]) -> list[Candidate]:
    """③ 按重排分数从高到低重新排. 分数一样时保持原来的先后."""
    order = sorted(range(len(ranked)), key=lambda i: scores[i], reverse=True)
    return [ranked[i] for i in order]


def to_hits(ranked: Sequence[Candidate], *, top_k: int) -> list[Hit]:
    """④ 前 top_k 个候选 → composer 的 Hit, 分数按名次换算 (第 r 名 1/r)."""
    return [Hit(c.doc_id, c.parent_seq, 1 / r) for r, c in enumerate(ranked[:top_k], start=1)]
