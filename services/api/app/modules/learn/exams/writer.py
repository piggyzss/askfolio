"""调模型的那一层: 读样卷格式、出一部分题、批改简答题. 每一步都是 ask_json (一次调用要一个 JSON).

模型的输出一律先校验再用: 字段缺了、题数不对、选择题不是 4 个选项、答案不是 A–D……
整部分作废, 抛 LearnGenerationError (前端提示重试), 不猜、不补.

DemoExamWriter: 开发环境的 e2e 测试用户用, 不调模型, 结果固定 (和一轮练习的 DemoTutor 一样).
"""

from collections.abc import Sequence
from dataclasses import dataclass
from typing import Any, Protocol

from pydantic import ValidationError

from app.core.errors import LearnGenerationError
from app.llm import LLMGateway
from app.llm.structured import UsageHook, ask_json
from app.modules.learn.exams import grading, prompts
from app.modules.learn.exams.schemas import (
    ExamBlueprint,
    ExamPart,
)

SAMPLE_MAX_CHARS = 20_000  # 样卷只用来读格式: 前 2 万字足够看出结构
LETTERS = "ABCD"


@dataclass(frozen=True)
class WrittenQuestion:
    prompt: str
    answer: str
    explanation: str
    passage: int  # 第几段原文 (从 0 开始)
    options: list[str] | None = None
    accept: tuple[str, ...] = ()


@dataclass(frozen=True)
class Grade:
    score: float
    feedback: str


class ExamWriter(Protocol):
    async def blueprint(self, sample: str, locale: str) -> ExamBlueprint: ...

    async def part(self, part: ExamPart, passages: Sequence[str]) -> list[WrittenQuestion]: ...

    async def grade(self, items: Sequence[dict[str, Any]], locale: str) -> dict[str, Grade]: ...


def _bad(what: str) -> LearnGenerationError:
    return LearnGenerationError(f"the model's {what} was unusable")


class LLMExamWriter:
    def __init__(self, gateway: LLMGateway, on_usage: UsageHook) -> None:
        self._gateway = gateway
        self._on_usage = on_usage

    async def blueprint(self, sample: str, locale: str) -> ExamBlueprint:
        data = await ask_json(
            self._gateway,
            self._on_usage,
            prompts.blueprint_system(locale),
            prompts.blueprint_message(sample[:SAMPLE_MAX_CHARS]),
            2000,
            step="exam",
        )
        return parse_blueprint(data)

    async def part(self, part: ExamPart, passages: Sequence[str]) -> list[WrittenQuestion]:
        data = await ask_json(
            self._gateway,
            self._on_usage,
            prompts.PART_SYSTEM,
            prompts.part_message(part, passages),
            600 + 350 * part.count,
            step="exam",
        )
        return parse_part(data, part, len(passages))

    async def grade(self, items: Sequence[dict[str, Any]], locale: str) -> dict[str, Grade]:
        data = await ask_json(
            self._gateway,
            self._on_usage,
            prompts.grade_system(locale),
            prompts.grade_message(items),
            300 + 150 * len(items),
            step="exam",
        )
        return parse_grades(data, {str(it["id"]): float(it["points"]) for it in items})


# ----------------------------------------------------------------------------- 校验


def parse_blueprint(data: Any) -> ExamBlueprint:
    """模型读出来的格式 → 蓝图. 题数、分值超出范围的先收拢 (模型常把 25 道写成一部分), 再按模型校验."""
    if not isinstance(data, dict) or not isinstance(data.get("parts"), list):
        raise _bad("exam format")
    parts = []
    for p in data["parts"][:8]:
        if not isinstance(p, dict) or p.get("kind") not in (
            "choice",
            "true_false",
            "fill_blank",
            "short_answer",
        ):
            continue
        try:
            count = min(max(int(p.get("count", 5)), 1), 20)
            points = min(max(float(p.get("points", 2)), 0.5), 50)
        except (TypeError, ValueError):
            continue
        parts.append(
            {
                "title": str(p.get("title") or "Part")[:120],
                "kind": p["kind"],
                "count": count,
                "points": points,
                "instructions": str(p.get("instructions") or "")[:500],
            }
        )
    try:
        minutes = min(max(int(data.get("minutes", 60)), 5), 240)
        return ExamBlueprint(
            title=str(data.get("title") or "Practice exam")[:120],
            minutes=minutes,
            parts=parts,  # type: ignore[arg-type]
            unsupported=[str(x)[:120] for x in data.get("unsupported") or []][:8],
        )
    except (TypeError, ValueError, ValidationError) as e:
        raise _bad("exam format") from e


def parse_part(data: Any, part: ExamPart, n_passages: int) -> list[WrittenQuestion]:
    items = data.get("questions") if isinstance(data, dict) else None
    if not isinstance(items, list) or len(items) < part.count:
        raise _bad(f"questions for {part.kind}")
    out = []
    for q in items[: part.count]:
        if not isinstance(q, dict):
            raise _bad("question")
        prompt, answer = str(q.get("prompt") or "").strip(), str(q.get("answer") or "").strip()
        if not prompt or not answer:
            raise _bad("question")
        try:
            passage = int(q.get("passage", 1)) - 1
        except (TypeError, ValueError):
            passage = 0
        options = None
        if part.kind == "choice":
            options = [str(o).strip() for o in q.get("options") or []]
            if len(options) != 4 or not all(options) or grading.choice_letter(answer) == "":
                raise _bad("choice question")
            answer = grading.choice_letter(answer)
        elif part.kind == "true_false":
            answer = grading.true_false(answer)
            if not answer:
                raise _bad("true/false question")
        out.append(
            WrittenQuestion(
                prompt=prompt,
                answer=answer,
                explanation=str(q.get("explanation") or "").strip(),
                passage=passage if 0 <= passage < n_passages else 0,
                options=options,
                accept=tuple(str(a) for a in q.get("accept") or [] if str(a).strip()),
            )
        )
    return out


def parse_grades(data: Any, points: dict[str, float]) -> dict[str, Grade]:
    items = data.get("grades") if isinstance(data, dict) else None
    if not isinstance(items, list):
        raise _bad("grading")
    out: dict[str, Grade] = {}
    for g in items:
        if not isinstance(g, dict) or str(g.get("id")) not in points:
            continue
        qid = str(g["id"])
        try:
            score = float(g.get("score", 0))
        except (TypeError, ValueError):
            continue
        # 分数夹在 0 和满分之间, 按 0.5 取整 (模型偶尔给 2.7 分)
        score = round(min(max(score, 0.0), points[qid]) * 2) / 2
        out[qid] = Grade(score=score, feedback=str(g.get("feedback") or "").strip())
    if set(out) != set(points):
        raise _bad("grading")
    return out


# ----------------------------------------------------------------------------- 演示


class DemoExamWriter:
    """不调模型: 蓝图固定两部分 (选择 2 道、简答 1 道), 题目用原文开头拼, 简答一律给一半分."""

    async def blueprint(self, sample: str, locale: str) -> ExamBlueprint:
        return ExamBlueprint(
            title="Demo exam",
            minutes=20,
            parts=[
                ExamPart(title="Multiple choice", kind="choice", count=2, points=5),
                ExamPart(title="Short answer", kind="short_answer", count=1, points=10),
            ],
            unsupported=["Listening"],
        )

    async def part(self, part: ExamPart, passages: Sequence[str]) -> list[WrittenQuestion]:
        out = []
        for i in range(part.count):
            idx = i % len(passages)
            head = " ".join(passages[idx].split()[:8])
            if part.kind == "choice":
                out.append(
                    WrittenQuestion(
                        prompt=f"Which phrase opens passage {idx + 1}?",
                        options=[head, "None of these", "Something else", "Not stated"],
                        answer="A",
                        explanation="It is the first words of the passage.",
                        passage=idx,
                    )
                )
            elif part.kind == "true_false":
                out.append(WrittenQuestion(f"The passage starts with: {head}", "true", "", idx))
            elif part.kind == "fill_blank":
                word = head.split()[0] if head else "word"
                out.append(WrittenQuestion(f"____ {' '.join(head.split()[1:])}", word, "", idx))
            else:
                out.append(WrittenQuestion("Summarize the passage.", head, "", idx))
        return out

    async def grade(self, items: Sequence[dict[str, Any]], locale: str) -> dict[str, Grade]:
        return {
            str(it["id"]): Grade(float(it["points"]) / 2, "Demo grading: half marks.")
            for it in items
        }


__all__ = ["LETTERS", "ExamWriter", "Grade", "WrittenQuestion"]
