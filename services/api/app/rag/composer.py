"""Composer: 检索命中的子块 → 送进 prompt 的上下文段落, 每段带一个引用编号.

它只负责 "组装": 不检索, 不重排, 不调模型, 而且是纯函数 -
给定同样的命中, 父块和预算, 输出永远一样. 所以它能脱离数据库和模型单独测试,
Day 7, 8 的评测也靠这一点: 检索结果固定, 只换组装策略, 看指标怎么变.

Day 5 还没有检索, 它暂时只被测试调用; Day 6 的 Retriever 产出 Hit 以后直接接上.

六个步骤 (architecture.md 里的 ①-⑥), 实际执行顺序是:
  ① 映射到父块    子块只用来匹配, 送给模型的是它所在的父块
  ② 去重          多个子块命中同一个父块, 只带一次, 分数取其中最高的
  ⑤ 按预算挑      分数高的父块先装, 装不下的跳过
  ③ 按原文排序    挑完再按原文顺序排: 文档按它最相关的那一段排先后, 同一文档内按位置排
  ④ 合并相邻父块  同一文档里挨着的两个父块并成一段, 读起来是连贯的原文
  ⑥ 编号          每段一个引用编号 [1] [2]..., 回答里用它标注出处
为什么先挑后排: 如果先按原文顺序排, 再从后面裁掉超出预算的部分,
被裁掉的可能恰好是最相关的那一段. 挑的时候看分数, 排的时候看位置, 两件事分开.
"""

from collections.abc import Iterable, Mapping
from dataclasses import dataclass

from app.rag.types import Chunk

# 父块的定位方式: (文档 id, 父块序号)
ParentKey = tuple[str, int]


@dataclass(frozen=True)
class Hit:
    """检索命中的一个子块. 组装只需要知道它属于哪个父块, 分数多少."""

    doc_id: str
    parent_seq: int
    score: float


@dataclass(frozen=True)
class Passage:
    """上下文里的一段.

    n                    引用编号, 从 1 开始
    char_start/char_end  在原文里的区间, 前端用它回到原文高亮 (引用锚点)
    text                 送给模型的文字. 合并过的段落是几个父块用空行连起来的,
                         所以它不一定等于原文[char_start:char_end] (父块之间原本的空白没有保留)
    """

    n: int
    doc_id: str
    char_start: int
    char_end: int
    text: str

# 组装 compose - 从命中和父块生成上下文段落
def compose(
    hits: Iterable[Hit], parents: Mapping[ParentKey, Chunk], *, max_tokens: int
) -> list[Passage]:
    """parents 由调用方按命中的父块从数据库里取好传进来.

    取不到的父块 (比如文档刚被删除) 直接跳过.
    """
    # ①② 每个父块只留一次, 记它被命中的最高分
    best: dict[ParentKey, float] = {}
    for hit in hits:
        key = (hit.doc_id, hit.parent_seq)
        if key in parents:
            best[key] = max(hit.score, best.get(key, hit.score))

    # ⑤ 按照max_tokens预算，分数从高到低往里装, 装不下的跳过 (后面更短的父块也许还装得下)
    chosen: list[ParentKey] = []
    used = 0
    for key in sorted(best, key=lambda k: best[k], reverse=True):
        if used + parents[key].tokens <= max_tokens:
            chosen.append(key)
            used += parents[key].tokens

    # ③ 按原文顺序排 - 文档的先后按它最相关的那一段决定 (chosen 此时还是按分数排的), 同一文档内按原文位置
    doc_rank: dict[str, int] = {}
    for doc_id, _ in chosen:
        doc_rank.setdefault(doc_id, len(doc_rank))
    chosen.sort(key=lambda k: (doc_rank[k[0]], k[1]))

    # ④ 合并序号相邻的父块 - 读起来是一段连贯的原文
    groups: list[list[ParentKey]] = []
    for key in chosen:
        if groups and groups[-1][-1] == (key[0], key[1] - 1):
            groups[-1].append(key)
        else:
            groups.append([key])

    # ⑥ 编号 - 每组一段, 编号从 1 开始
    return [
        Passage(
            n=n,
            doc_id=group[0][0],
            char_start=parents[group[0]].char_start,
            char_end=parents[group[-1]].char_end,
            text="\n\n".join(parents[k].text for k in group),
        )
        for n, group in enumerate(groups, start=1)
    ]
