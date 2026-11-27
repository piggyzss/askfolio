"""判分 (纯函数): 客观题 (选择、判断、填空) 在这里判; 简答题由模型批改 (service.submit 调),
这里只挑出要批的题 (short_answer_items), 再把批改结果和客观题一起算成整张卷子的分 (score_paper).

填空题按「规范化后相等」判: 忽略大小写、首尾空白、多余空格和句末标点 (含中文标点).
不做「意思差不多」的模糊匹配: 那是简答题的事; 同一个词的其他写法由出题时的 accept 列出.
"""

import re
import unicodedata
from collections.abc import Mapping
from typing import Any

from app.modules.learn.exams.schemas import Grade

_TRAILING = re.compile(r"[\s.,;:!?。，；：！？、\"'“”‘’]+$")
_LEADING = re.compile(r"^[\s\"'“”‘’]+")


def normalize(text: str) -> str:
    text = unicodedata.normalize("NFKC", text).casefold().strip()
    text = _TRAILING.sub("", _LEADING.sub("", text))
    return re.sub(r"\s+", " ", text)


def choice_letter(answer: str) -> str:
    """「b」「B.」「(B)」都当成 B."""
    m = re.search(r"[A-Da-d]", answer)
    return m.group(0).upper() if m else ""


def true_false(answer: str) -> str:
    a = normalize(answer)
    if a in ("true", "t", "对", "正确", "是", "√", "yes"):
        return "true"
    if a in ("false", "f", "错", "错误", "否", "×", "no"):
        return "false"
    return ""


def is_correct(kind: str, expected: str, accept: list[str], answer: str) -> bool:
    if not answer.strip():
        return False
    if kind == "choice":
        return choice_letter(answer) == choice_letter(expected)
    if kind == "true_false":
        return true_false(answer) == true_false(expected)
    if kind == "fill_blank":
        return normalize(answer) in {normalize(x) for x in [expected, *accept] if x.strip()}
    raise ValueError(f"not an objective kind: {kind}")


def short_answer_items(parts: list[dict[str, Any]], answers: Mapping[str, str]) -> list[dict[str, Any]]:
    """要交给模型批改的简答题: 只挑有作答的 (没作答的直接 0 分, 不花钱)."""
    return [
        {
            "id": q["id"],
            "prompt": q["prompt"],
            "reference": q["answer"],
            "points": part["points"],
            "answer": answers.get(q["id"], ""),
        }
        for part in parts
        if part["kind"] == "short_answer"
        for q in part["questions"]
        if answers.get(q["id"], "").strip()
    ]


def score_paper(
    parts: list[dict[str, Any]], answers: Mapping[str, str], grades: Mapping[str, Grade]
) -> dict[str, Any]:
    """整张卷子的判分结果: 每题得分 / 标准答案 / 解析, 每部分小计, 总分 (存进 exams 集合的 result)."""
    questions, part_results = [], []
    for part in parts:
        got = 0.0
        for q in part["questions"]:
            answer = answers.get(q["id"], "")
            if part["kind"] == "short_answer":
                g = grades.get(q["id"])
                score, feedback = (g.score, g.feedback) if g else (0.0, "")
            else:
                ok = is_correct(part["kind"], q["answer"], q.get("accept", []), answer)
                score, feedback = (part["points"] if ok else 0.0), ""
            got += score
            questions.append(
                {
                    "id": q["id"],
                    "answer": answer,
                    "score": score,
                    "max_score": part["points"],
                    "correct": score >= part["points"],
                    "expected": q["answer"],
                    "explanation": q["explanation"],
                    "feedback": feedback,
                    "source": q.get("source"),
                }
            )
        part_results.append(
            {
                "title": part["title"],
                "score": got,
                "max_score": part["points"] * len(part["questions"]),
            }
        )
    return {
        "score": sum(p["score"] for p in part_results),
        "max_score": sum(p["max_score"] for p in part_results),
        "parts": part_results,
        "questions": questions,
    }
