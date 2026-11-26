"""Splitter: 纯文本 → 父块[], 每个父块里有子块[]. 只管切, 不知道检索的存在.

为什么要切两层, 见 docs/architecture.md 第三节: 子块小, 用来做向量匹配; 父块大, 用来喂给模型.

算法分两步, 父块和子块用的是同一套:
  1. 递归切开: 一段文本超过上限, 就在 "最像边界" 的地方切开.
     先找 Markdown 标题, 没有就找空行 (段落), 再没有就依次找换行, 句末, 空格, 最后才按字符硬切.
     切出来的小段如果还超过上限, 就用下一级边界继续切.
  2. 贪心合并: 切出来的小段按顺序往一个块里装, 装不下了就开一个新块.
  先切碎再合并, 这样块的大小接近上限, 切口又尽量落在好的位置上.
  父块切整篇文档; 子块在每个父块内部切, 所以子块永远不会跨过父块的边界.

偏移量: 每个块记录 [char_start, char_end), 并且始终满足 text == 原文[char_start:char_end].
  这是 Day 6 引用溯源的基础: 引用指向原文里的一个区间, 前端靠它高亮原文.
  所以切分时**不能改写文本** (不能合并空格, 不能删换行), 只能决定在哪里切.
  块首尾的空白不算进块里 (区间往里收), 所以块和块之间只会隔着空白.

为什么子块之间不重叠: 常见做法是让相邻子块重叠一小段, 免得一句话被切断后两边都匹配不上.
  但我们命中子块以后, 送给模型的是整个父块, 被切断的上下文在父块里是完整的, 重叠的收益小了很多.
  不重叠还能保证 "子块恰好铺满父块", 测试更简单. 到底要不要重叠, Day 8 用评测数据来决定.

已知的不足: 一个很长的小节被拆开时, 它的标题行可能被合并进上一个块的末尾, 和正文分开.
  对策 (heading_break, 默认关, 见 docs/ideas/rag/retrieval-tuning.md 第 1 节): 下一段以 Markdown 标题开头,
  而当前块已经装到上限的 heading_break 比例以上, 就提前开新块, 让标题和它的正文待在一起.
"""

import re
from itertools import pairwise

from app.rag.types import Chunk, ParentChunk

# 大小上限 (估算的 token 数). 父块约 1500-2000, 子块约 200-400 (见 architecture.md).
# 贪心合并会把块装到接近上限, 所以这里写的是上限, 不是目标值.
PARENT_MAX_TOKENS = 2000
CHILD_MAX_TOKENS = 400

# 中日韩文字和全角标点: 大约一个字符一个 token
_CJK = re.compile(r"[　-〿぀-ヿ㐀-䶿一-鿿가-힯＀-￯]")


def estimate_tokens(text: str) -> int:
    """估算 token 数: 中日韩字符每个算 1 个, 其他字符每 4 个算 1 个.

    为什么不用真正的分词器: Claude 的分词器没有可以本地运行的版本, 调接口数 token 又太慢, 太贵;
    而切分只需要知道大概的大小. 估算偏大一点没关系, 偏大只会让块切得稍小.
    这个估算有一个重要的性质: 每个字符最多算 1 个 token, 硬切时靠它保证不超上限.
    """
    cjk = len(_CJK.findall(text))
    return cjk + (len(text) - cjk + 3) // 4


# 切分点, 从 "最像边界" 到 "实在没办法" 排列. 在每个匹配的末尾切开 (分隔符留在前一段的末尾).
_BOUNDARIES = [
    re.compile(r"\n(?=#{1,6} )"),  # Markdown 标题之前: 标题和它下面的内容放在一起
    re.compile(r"\n[ \t]*\n"),  # 空行: 段落之间
    re.compile(r"\n"),  # 换行
    re.compile(r"(?<=[.!?])[ \t]+|(?<=[。！？；])"),  # 句末. 英文句号后面要有空格, 免得把 3.14 切开
    re.compile(r"[ \t]+"),  # 词之间
]

Span = tuple[int, int]

# 递归切分
def _split(text: str, start: int, end: int, max_tokens: int, level: int = 0) -> list[Span]:
    """把 [start, end) 切成首尾相接的若干段, 然后估算token数, 确保每段都不超过 max_tokens."""
    if estimate_tokens(text[start:end]) <= max_tokens:
        return [(start, end)]

    # 没有任何边界可用 (比如一长串没有空格的字符): 按字符硬切.
    if level == len(_BOUNDARIES):
        # 每个字符最多算 1 个 token, 所以 max_tokens 个字符一定不超
        return [(i, min(i + max_tokens, end)) for i in range(start, end, max_tokens)]
    # 边界可用：按照 _BOUNDARIES 切分点优先级从高到低 排列. 在每个匹配的末尾切开 (分隔符留在前一段的末尾).
    cuts = [m.end() for m in _BOUNDARIES[level].finditer(text, start, end) if start < m.end() < end]

    # 最前面的 span 是「要收集的东西」，后面两个 for 按书写顺序从外到内嵌套。等价于：
    # result = []
    # for s, e in pairwise([start, *cuts, end]):                 # 外层：每一小段
    #     for span in _split(text, s, e, max_tokens, level + 1):   # 内层：这一小段继续切出来的每一块
    #         result.append(span)
    # return result

    return [
        span
        for s, e in pairwise([start, *cuts, end])  # 相邻两个切口之间是一小段
        for span in _split(text, s, e, max_tokens, level + 1)  # # 对这一小段，用下一级边界继续切 - 递归
    ]

# 贪心合并
_HEADING = re.compile(r"#{1,6}\s")


def _pack(
    text: str, spans: list[Span], max_tokens: int, heading_break: float = 0.0
) -> list[Span]:
    """相邻的小段按顺序往一个块里装, 装不下就开新块.

    heading_break (0–1, 0 = 关): 下一段是标题、当前块已经装了上限的这个比例以上, 也开新块.
    比例太低会切出很多小块 (每个标题一块), 所以只在「已经装了不少」时才提前断开.

    块的 token 数用各段之和来算, 不再把整块拼起来重新估算 - 估算是向上取整的,
    各段之和只会大于等于整块的估算值, 所以不会超上限, 而且不用反复扫描文本.
    """
    packed: list[Span] = []
    start, end, tokens = spans[0][0], spans[0][0], 0
    for s, e in spans:
        t = estimate_tokens(text[s:e])
        full = tokens + t > max_tokens
        heading = (
            heading_break > 0
            and tokens >= heading_break * max_tokens
            and _HEADING.match(text, s) is not None
        )
        if (full or heading) and end > start:
            packed.append((start, end))
            start, tokens = s, 0
        end, tokens = e, tokens + t
    packed.append((start, end))
    return packed


def _trim(text: str, start: int, end: int) -> Span:
    """区间往里收, 去掉首尾的空白."""
    while start < end and text[start].isspace():
        start += 1
    while end > start and text[end - 1].isspace():
        end -= 1
    return start, end


def _chunk_spans(
    text: str, start: int, end: int, max_tokens: int, heading_break: float = 0.0
) -> list[Span]:
    spans = (
        _trim(text, s, e)
        for s, e in _pack(text, _split(text, start, end, max_tokens), max_tokens, heading_break)  # 先递归切，再贪心合并
    )
    return [(s, e) for s, e in spans if s < e]  # 只有空白的段丢掉


def split(
    text: str,
    *,
    parent_max_tokens: int = PARENT_MAX_TOKENS,
    child_max_tokens: int = CHILD_MAX_TOKENS,
    heading_break: float = 0.0,
) -> list[ParentChunk]:
    """切分一篇文档. 只有空白的文档返回空列表. 上限做成参数, 是为了 Day 8 对比不同的切分大小."""

    def chunk(seq: int, start: int, end: int) -> Chunk:
        piece = text[start:end]
        return Chunk(
            seq=seq, char_start=start, char_end=end, text=piece, tokens=estimate_tokens(piece)
        )

    parents: list[ParentChunk] = []
    child_seq = 0  # 子块在整篇文档里连续编号, 不是每个父块从 0 开始
    # 外层：切父块，内层：切子块
    for seq, (start, end) in enumerate(_chunk_spans(text, 0, len(text), parent_max_tokens, heading_break)):
        children = []
        for s, e in _chunk_spans(text, start, end, child_max_tokens, heading_break):
            children.append(chunk(child_seq, s, e))
            child_seq += 1
        parent = chunk(seq, start, end)
        parents.append(ParentChunk(**vars(parent), children=tuple(children)))
    return parents
