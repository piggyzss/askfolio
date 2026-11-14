"""关键词检索: BM25. 纯函数, 不碰数据库.

为什么向量检索之外还要关键词:
  向量比的是 "意思", 对专有名词, 错误码, 函数名, 配置项 (useLayoutEffect, 4090102, retrieval_top_k)
  反而不敏感 - 它们在向量空间里只是 "某个技术词", 和别的技术词离得不远.
  关键词检索比的是 "字面": 问题里有 4090102, 就去找原文里有 4090102 的块, 一找一个准.
  两种结果合并 (fusion.py), 取长补短, 这就是混合检索 (Hybrid Search).

BM25: 最常用的关键词打分公式 (搜索引擎几十年的老办法). 一个词对一个块的贡献取决于三件事:
  - 这个词在块里出现几次 (tf): 越多越相关, 但有上限 (k1 控制饱和: 出现 10 次不比 3 次相关多少)
  - 这个词有多稀有 (idf): 几乎每块都有的词 (的, the) 没有区分度, 稀有的词 (4090102) 才是线索
  - 块有多长: 长块天然包含更多词, 要扣一点 (b 控制扣多少)

分词 (tokenize):
  - 英文, 数字, 下划线: 按词切, 转小写 (useLayoutEffect → uselayouteffect, 4090102, top_k)
  - 中文: 没有空格, 用 "二元组" (相邻两个字一组): "清理函数" → 清理, 理函, 函数.
    不用分词词典 (jieba 之类), 不加依赖; 二元组在检索里效果接近词典分词, 是中文全文检索的常见做法
  - 英文的常见虚词 (the, how, does...) 去掉: 它们几乎每块都有, 只会带来噪音
"""

import math
import re
from collections import Counter
from collections.abc import Sequence

# BM25 的两个常用默认值
K1 = 1.2
B = 0.75

_WORD = re.compile(r"[A-Za-z0-9_]+")
_CJK_RUN = re.compile(r"[㐀-䶿一-鿿]+")

_STOPWORDS = frozenset(
    "a an and are as at be by can do does for from how i if in is it of on or so that the "
    "this to was what when where which who why will with you your".split()
)


def tokenize(text: str) -> list[str]:
    """一段文字 → 词的列表 (可以重复, BM25 要数次数)."""
    tokens = [w.lower() for w in _WORD.findall(text)]
    tokens = [t for t in tokens if t not in _STOPWORDS]
    for run in _CJK_RUN.findall(text):
        if len(run) == 1:
            tokens.append(run)
        else:
            tokens.extend(run[i : i + 2] for i in range(len(run) - 1))
    return tokens


# 标识符: 错误码, 配置项, 函数名, HTTP 头这类 "必须一字不差" 的写法, 至少 4 个字符:
#   带数字或下划线          5030301, max_attempts, AUTH_SECRET
#   小写开头的驼峰          setOnInsert, useLayoutEffect
#   每段大写开头的连字符    X-Accel-Buffering, Last-Event-ID (HTTP 头)
# 产品名 (GitHub, JavaScript, EventSource) 和普通的连字符词 (server-side) 不算:
# 它们在知识库里出现过不代表文档里有答案, 放行会让第一道拒答关失效
_WORD_WITH_HYPHENS = re.compile(r"[A-Za-z0-9_$]+(?:-[A-Za-z0-9_]+)*")
_LOWER_CAMEL = re.compile(r"^[a-z]+[A-Z]")
_HEADER = re.compile(r"^[A-Z][A-Za-z0-9]*(?:-[A-Z][A-Za-z0-9]*)+$")


def identifiers(text: str) -> list[str]:
    """问题里的标识符 (保留原样, 不转小写)."""
    out = []
    for word in _WORD_WITH_HYPHENS.findall(text):
        core = word.lstrip("$")
        if len(core) < 4:
            continue
        if (
            any(ch.isdigit() for ch in core)
            or "_" in core
            or _LOWER_CAMEL.match(core)
            or _HEADER.match(core)
        ):
            out.append(core)
    return out


def bm25_scores(query: str, documents: Sequence[str]) -> list[float]:
    """每个文档 (这里是子块) 对这个问题的 BM25 分数, 顺序和 documents 一致. 0 = 一个词都没对上.

    idf 用这批文档自己算 (一个知识库就是一个小语料库), 不需要提前建索引.
    """
    query_terms = set(tokenize(query))
    if not query_terms or not documents:
        return [0.0] * len(documents)
    counts = [Counter(tokenize(d)) for d in documents]
    lengths = [sum(c.values()) for c in counts]
    avg_len = sum(lengths) / len(lengths) or 1.0
    n = len(documents)
    idf = {
        term: math.log(1 + (n - df + 0.5) / (df + 0.5))
        for term in query_terms
        if (df := sum(1 for c in counts if term in c))
    }
    scores: list[float] = []
    for c, length in zip(counts, lengths, strict=True):
        score = 0.0
        for term, weight in idf.items():
            tf = c.get(term, 0)
            if tf:
                score += weight * tf * (K1 + 1) / (tf + K1 * (1 - B + B * length / avg_len))
        scores.append(score)
    return scores
