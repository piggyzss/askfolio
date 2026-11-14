"""评测集: corpus/ 里的文档 + questions.jsonl 里的问题.

文档是项目自己的几篇学习文档 (从 docs/ 复制了一份快照): 内容是公开的, 评测可以随时复现;
不用 docs/ 原文件, 是因为它们还在改, 一改, 标准答案的位置就可能对不上.

每个有答案的问题标注两样: 答案在哪份文档 (doc), 原文里能作为答案依据的一句话 (quote).
quote 必须是原文里一字不差的片段: 加载时找不到就直接报错, 不会带着错误的标注跑出一个假的分数.
没有 doc 的是 "文档里没有答案" 的问题, 用来校准拒答 (相似度阈值).
带 "set": "hard" 的是难题, 报告里单独统计 (见 Question.hard).
"""

import json
from dataclasses import dataclass
from pathlib import Path

from eval.metrics import Span

ROOT = Path(__file__).parent
CORPUS = ROOT / "corpus"
QUESTIONS = ROOT / "questions.jsonl"


@dataclass(frozen=True)
class Question:
    id: str
    question: str
    gold: Span | None  # None: 文档里没有答案
    # 难题 (Day 8 补的): 专有名词 / 错误码 / 配置项, 跨语言, 换说法, 话题很像但文档里没有.
    # 原来的 33 题 (Day 7) 已经接近满分, 看不出新方法有没有用; 难题单独统计, 原题照样能和 Day 7 比
    hard: bool = False


def load_corpus() -> dict[str, str]:
    """文件名 → 全文."""
    return {p.name: p.read_text(encoding="utf-8") for p in sorted(CORPUS.glob("*.md"))}


def load_questions(corpus: dict[str, str]) -> list[Question]:
    out: list[Question] = []
    for line_no, line in enumerate(QUESTIONS.read_text(encoding="utf-8").splitlines(), start=1):
        if not line.strip():
            continue
        row = json.loads(line)
        gold = None
        if "doc" in row:
            text = corpus.get(row["doc"])
            if text is None:
                raise ValueError(f"questions.jsonl:{line_no}: unknown doc {row['doc']!r}")
            start = text.find(row["quote"])
            if start < 0:
                raise ValueError(f"questions.jsonl:{line_no}: quote not found in {row['doc']}")
            gold = Span(row["doc"], start, start + len(row["quote"]))
        out.append(Question(row["id"], row["question"], gold, hard=row.get("set") == "hard"))
    return out
