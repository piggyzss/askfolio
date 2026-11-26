"""拍照识别的评测指标: 纯函数 (tests/test_ocr_metrics.py 单独测它们).

比的是「模型照抄出来的文字」和「人工整理的正确文字」差多少. 先把两边都规范一下 (normalize),
排版上的差别 (多一个空格, Markdown 的 # 号, 标点) 不算错, 只比字本身.

  cer          字符错误率: 编辑距离 / 正确文字的字数. 中文按字算, 0 = 一字不差
  wer          单词错误率: 只看英文单词 (中文没有空格分词, 用 cer)
  fabrication  编造率: 输出里有、正确文字里没有的字, 占输出的比例 (多字集合差, 不看顺序).
               这是最要紧的指标: 漏几个字用户看得出来, 编出来的字会被当成原文引用
"""

import re
import unicodedata
from collections import Counter

_MARKDOWN = re.compile(r"(^#{1,6}\s+|^\s*[-*+]\s+|^\s*\d+\.\s+|\*\*|__|`)", re.MULTILINE)
_SPACE = re.compile(r"\s+")


def normalize(text: str) -> str:
    """只留下字: 去掉 Markdown 记号, 全角转半角 (NFKC), 统一小写, 空白和标点都去掉.

    标点不比: 中文句号「。」和英文句点「.」、全角冒号和半角冒号, 对读懂内容没有影响, 不该算识别错.
    """
    text = _MARKDOWN.sub("", text)
    text = unicodedata.normalize("NFKC", text).lower()
    text = "".join(c for c in text if not unicodedata.category(c).startswith(("P", "S")))
    return _SPACE.sub("", text)


def edit_distance(a: str, b: str) -> int:
    """Levenshtein 距离 (插入, 删除, 替换各算 1), 两行滚动数组."""
    if len(a) < len(b):
        a, b = b, a
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, start=1):
        cur = [i]
        for j, cb in enumerate(b, start=1):
            cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (ca != cb)))
        prev = cur
    return prev[-1]


def cer(output: str, truth: str) -> float:
    o, t = normalize(output), normalize(truth)
    if not t:
        return 0.0 if not o else 1.0
    return edit_distance(o, t) / len(t)


def _words(text: str) -> list[str]:
    return re.findall(r"[a-z0-9]+", unicodedata.normalize("NFKC", text).lower())


def wer(output: str, truth: str) -> float | None:
    """英文单词错误率. 正确文字里没有英文单词时返回 None (这一页不算)."""
    o, t = _words(output), _words(truth)
    if not t:
        return None
    # 把每个单词映射成一个字符, 复用字符的编辑距离
    vocab: dict[str, str] = {}
    def code(ws: list[str]) -> str:
        return "".join(vocab.setdefault(w, chr(0xE000 + len(vocab))) for w in ws)
    return edit_distance(code(o), code(t)) / len(t)


def fabrication(output: str, truth: str) -> float:
    o, t = Counter(normalize(output)), Counter(normalize(truth))
    total = sum(o.values())
    if not total:
        return 0.0
    extra = sum((o - t).values())
    return extra / total
