"""学习链路的评测: 调真模型 (平台的 key), 花钱 (几分钱).

    cd services/api && uv run python -m eval.learn.run

四项, 每项的问题都是 "改了提示词 / 换了模型之后, 有没有变差":
  1. 切节      语料 8 份文档: 有标题时按标题分 (不调模型); 去掉标题后让模型分.
               是否覆盖全文, 节数是否合适
  2. 出题      从语料取 10 节, 三种题型轮着出: 能不能解析, 出处能不能在原文里找到 (有没有依据)
  3. 批改      金标集 (grading.jsonl): 模型的结论和应得结论一致的比例, 混淆表
  4. 追问      金标里 "漏了要点" 的: 追问和 "漏了什么" 有没有把答案说出来
另外每一步记速度和成本 (speed): 调用次数, 首字 / 写完耗时 (p50, p90), 平均 token, 每次多少钱.
换模型 / 改提示词时, 准不准和快不快、贵不贵一起看.

结果写到 report.md 和 baseline.json; 有旧的 baseline 时打印对比.

只测批改和追问 (最常调、用户在等的那一步; 十几次调用, 一两分钱), 不写 report / baseline:
    cd services/api && uv run python -m eval.learn.run --only grading --repeat 2
"""

import argparse
import asyncio
import json
import sys
import time
from collections.abc import Awaitable, Callable
from typing import Any

from app.core.errors import DomainError
from app.llm import Completion, get_llm
from app.modules.documents.index.services.sectioning import split_document
from app.modules.learn.graph.state import Mode, Question
from app.modules.learn.graph.tutor import LLMTutor
from app.rag.sections import MAX_SECTIONS, MIN_SECTIONS, SHORT_DOC
from scripts.llm_costs import summarize

from eval.learn.metrics import (
    CORPUS,
    HERE,
    accuracy,
    confusion,
    corpus_sections,
    grounded,
    leaked,
    load_grading,
    passage_for,
    passage_of,
    section_ok,
    strip_headings,
)

MODES: list[Mode] = ["quick", "explain", "cards"]


async def retrying[T](call: Callable[..., Awaitable[T]], *args: Any) -> T:
    """被限流 / 服务商一时不可用 (retryable 的错误) 时等一等再试: 免费档的模型每分钟有调用上限."""
    attempts = 4
    for attempt in range(attempts - 1):
        try:
            return await call(*args)
        except DomainError as e:
            if not e.retryable:
                raise
            await asyncio.sleep(15 * (attempt + 1))
    return await call(*args)


QUESTION_DOCS = ["rag.md", "errors.md"]  # 出题用这两份, 各取 5 节


class Usage:
    def __init__(self) -> None:
        self.calls = 0
        self.input_tokens = 0
        self.output_tokens = 0
        self.completions: list[Completion] = []  # 每次调用的账单 (带步骤和耗时), 算速度用

    async def __call__(self, c: Completion) -> None:
        self.calls += 1
        self.input_tokens += c.input_tokens
        self.output_tokens += c.output_tokens
        self.completions.append(c)

    def speed(self) -> dict[str, Any]:
        """每一步的速度和成本, 和 scripts/llm_costs.py 同一种算法 (那边算线上的, 这里算评测这一次的)."""
        rows = [
            {
                "step": c.step,
                "model": c.model,
                "input_tokens": c.input_tokens,
                "output_tokens": c.output_tokens,
                "first_token_ms": c.first_token_ms,
                "total_ms": c.total_ms,
            }
            for c in self.completions
        ]
        keys = ("calls", "first_p50", "total_p50", "total_p90", "avg_in", "avg_out", "cost_per_call")
        return {g["step"]: {k: g[k] for k in keys} for g in summarize(rows)}


async def eval_sections(gateway: Any, usage: Usage) -> tuple[dict[str, Any], list[str]]:
    rows: list[str] = [
        "| 文档 | 字数 | 按标题 | 去掉标题后 (方法) | 模型分的节 |",
        "|---|---|---|---|---|",
    ]
    heading_ok = model_ok = model_used = 0
    docs = sorted(p.name for p in CORPUS.glob("*.md"))
    for doc in docs:
        text, spans = corpus_sections(doc)
        ok_h = section_ok(spans, len(text), 2, MAX_SECTIONS)
        plain = strip_headings(text)
        plain_spans, method = await retrying(split_document, plain, doc, gateway, usage)
        low = MIN_SECTIONS - 2 if len(plain) >= SHORT_DOC else 1
        ok_m = section_ok(plain_spans, len(plain), low, MAX_SECTIONS)
        heading_ok += ok_h
        model_ok += ok_m
        model_used += method == "model"
        titles = " / ".join(s.title[:12] for s in plain_spans[:6])
        rows.append(
            f"| {doc} | {len(text)} | {len(spans)} {'✓' if ok_h else '✗'} "
            f"| {len(plain_spans)} {'✓' if ok_m else '✗'} ({method}) | {titles} |"
        )
    n = len(docs)
    return {
        "heading_ok": heading_ok / n,
        "model_ok": model_ok / n,
        "model_used": model_used / n,
    }, rows


async def eval_questions(tutor: LLMTutor) -> tuple[dict[str, Any], list[str]]:
    passages = []
    for doc in QUESTION_DOCS:
        text, spans = corpus_sections(doc)
        passages += [passage_of(doc, text, s) for s in spans[:5]]
    plan = [(p, MODES[i % len(MODES)]) for i, p in enumerate(passages)]
    started = time.monotonic()
    try:
        questions: list[Question] = await retrying(tutor.write_batch, plan)
    except Exception as e:  # 解析 / 校验失败本身就是要报告的结果
        return {"parsed": 0.0, "grounded": 0.0, "seconds": None}, [f"出题失败: {e}"]
    seconds = round(time.monotonic() - started, 1)
    ok = [grounded(q["sources"][0], p) for q, (p, _) in zip(questions, plan, strict=True)]
    rows = ["| # | 题型 | 题目 | 出处在原文里 |", "|---|---|---|---|"]
    rows += [
        f"| {i} | {q['kind']} | {q['prompt'][:50]} | {'✓' if g else '✗'} |"
        for i, (q, g) in enumerate(zip(questions, ok, strict=True))
    ]
    return {"parsed": 1.0, "grounded": sum(ok) / len(ok), "seconds": seconds}, rows


async def eval_grading(tutor: LLMTutor) -> tuple[dict[str, Any], list[str]]:
    cases = load_grading()
    pairs: list[tuple[str, str]] = []
    follow_ups: list[tuple[str, list[str]]] = []
    separate = 0  # 批改没顺带写追问, 只好单独再调一次的次数 (越少越好: 每次多一个来回)
    rows = ["| 用例 | 应得 | 模型 | 讲到了 / 漏了 |", "|---|---|---|---|"]
    for case in cases:
        passage = passage_for(case.doc, case.section)
        question: Question = {
            "id": case.id,
            "kind": "explain",
            "section_id": passage["section_id"],
            "prompt": case.question,
            "choices": None,
            "answer": case.key_points,
            "explanation": "",
            "sources": [],
            "takeaway": "",
        }
        try:
            grade = await retrying(tutor.grade_explanation, question, [passage], case.answer)
        except DomainError as e:  # 重试也不行: 记成 "error", 算作不一致, 接着跑下一条
            pairs.append((case.expected, "error"))
            rows.append(f"| {case.id} | {case.expected} | error ✗ | {e.message[:60]} |")
            continue
        pairs.append((case.expected, grade.verdict))
        mark = "" if case.expected == grade.verdict else " ✗"
        rows.append(
            f"| {case.id} | {case.expected} | {grade.verdict}{mark} "
            f"| {grade.covered[:40]} / {grade.missing[:40]} |"
        )
        # 追问: 只看应得 missing, 模型也判了 missing 的 (会真的被追问的那些).
        # 和线上一样: 先用批改时顺带写好的追问, 没给才单独调一次 (这时算一次 "单独追问")
        if case.expected == "missing" and grade.verdict == "missing":
            ask = grade.follow_up
            if not ask:
                separate += 1
                ask = await retrying(
                    tutor.write_follow_up, question, [passage], case.answer, grade.missing
                )
            follow_ups.append((case.id, leaked(f"{ask} {grade.missing}", case.leak)))
            rows.append(f"| ↳ 追问 | | | {ask[:80]} |")
    leak_free = [not words for _, words in follow_ups]
    metrics = {
        "accuracy": accuracy(pairs),
        "confusion": confusion(pairs),
        "follow_ups": len(follow_ups),
        "follow_up_leak_free": sum(leak_free) / len(leak_free) if leak_free else None,
        "follow_up_separate_calls": separate,
    }
    leaks = [f"- {cid}: 说出了 {words}" for cid, words in follow_ups if words]
    return metrics, rows + ([""] + ["**泄露答案的追问**："] + leaks if leaks else [])


def compare(old: dict[str, Any], new: dict[str, Any], prefix: str = "") -> list[str]:
    """打印数值类指标的变化 (嵌套的逐层比)"""
    lines: list[str] = []
    for key, value in new.items():
        before = old.get(key)
        if isinstance(value, dict) and isinstance(before, dict) and key != "confusion":
            lines += compare(before, value, f"{prefix}{key}.")
        elif isinstance(value, int | float) and isinstance(before, int | float):
            delta = value - before
            sign = "↑" if delta > 0 else "↓" if delta < 0 else "="
            lines.append(f"  {prefix}{key}: {before:.2f} → {value:.2f} {sign}")
    return lines


async def grading_only(tutor: LLMTutor, usage: Usage, repeat: int) -> None:
    """只跑批改 + 追问, 打印准确率和速度; 不写 report / baseline (那是完整评测的)."""
    for _ in range(repeat):
        grading, _rows = await eval_grading(tutor)
        print(json.dumps(grading, ensure_ascii=False))
    print(json.dumps(usage.speed(), ensure_ascii=False, indent=2))


async def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--only", choices=["grading"])
    parser.add_argument("--repeat", type=int, default=1, help="只测批改时跑几遍 (样本多一些, 耗时更准)")
    args = parser.parse_args()
    gateway = get_llm()
    if gateway is None:
        sys.exit("没有配置平台的模型 key (ASKFOLIO_PLATFORM_LLM_KEY), 跑不了学习评测")
    usage = Usage()
    tutor = LLMTutor(gateway, usage)
    if args.only == "grading":
        await grading_only(tutor, usage, args.repeat)
        return

    sections, section_rows = await eval_sections(gateway, usage)
    questions, question_rows = await eval_questions(tutor)
    grading, grading_rows = await eval_grading(tutor)
    result = {"sections": sections, "questions": questions, "grading": grading}
    speed = usage.speed()  # 耗时每次会有波动: 只写进报告, 不进 baseline 的对比

    report = [
        "# 学习链路评测",
        "",
        "> `uv run python -m eval.learn.run` 生成; 调真模型.",
        "> 每项的含义见 eval/learn/run.py 开头.",
        f"> 本次: {usage.calls} 次调用, "
        f"输入 {usage.input_tokens} / 输出 {usage.output_tokens} token.",
        "",
        "## 汇总",
        "",
        "```json",
        json.dumps(result, ensure_ascii=False, indent=2),
        "```",
        "",
        "## 速度和成本（每一步）",
        "",
        "```json",
        json.dumps(speed, ensure_ascii=False, indent=2),
        "```",
        "",
        "## 1. 切节",
        "",
        *section_rows,
        "",
        "## 2. 出题",
        "",
        *question_rows,
        "",
        "## 3. 批改和追问",
        "",
        *grading_rows,
        "",
    ]
    (HERE / "report.md").write_text("\n".join(report))

    baseline = HERE / "baseline.json"
    if baseline.exists():
        print("和上次的 baseline 比:")
        print("\n".join(compare(json.loads(baseline.read_text()), result)) or "  (没有可比的数值)")
    baseline.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n")
    print(json.dumps(result, ensure_ascii=False, indent=2))
    print(f"报告: {HERE / 'report.md'}")


if __name__ == "__main__":
    asyncio.run(main())
