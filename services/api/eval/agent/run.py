"""跑一遍 Research Agent 固定样本与人工复核 Bad Case 回归评测。

运行 (在 services/api 下):
    uv run python -m eval.agent.run --dataset baseline --max-samples 3
    uv run python -m eval.agent.run --dataset all --output-dir artifacts/research-agent-eval
    uv run python -m eval.agent.run --answers  # 额外生成最终答案并评估引用结构，会增加模型调用和费用
    uv run python -m eval.agent.run --judge    # 仅对人工标注样本生成答案并额外调用 Judge

默认运行真实 Research Agent，并执行确定性轨迹 / 决策 / 证据评测。
--answers / --judge 才会额外调用最终答案模型；--judge 还会调用 Judge 模型。
固定样本来自 questions.jsonl；bad_cases.json 中只有通过脱敏和人工复核校验的案例才会自动加入轨迹回归。
summary.json / report.md 和每个样本的 cases/*.json 写入 output-dir。
"""

import argparse
import asyncio
import json
import os
import re
from dataclasses import asdict
from datetime import UTC, datetime
from pathlib import Path

from app.core import db as database
from app.core import tracing
from app.core.config import get_settings
from app.llm import get_llm
from app.llm.types import Completion
from app.modules.ask.agent import graph as agent
from app.modules.documents import api as documents
from app.modules.documents.schemas import AnswerSource
from app.modules.tools import api as tools

from eval.agent.abstention import summarize_abstention
from eval.agent.answers import CitationScore, score_citations, summarize_citations
from eval.agent.bad_cases import load_bad_cases
from eval.agent.dataset import select_samples
from eval.agent.decisions import (
    ArgumentScore,
    DecisionScore,
    StopScore,
    score_argument_validity,
    score_decisions,
    score_stop_decision,
    summarize_decisions,
)
from eval.agent.evidence import EvidenceScore, score_evidence, summarize_evidence
from eval.agent.judge import AnswerJudgeResult, judge_answer, summarize_judges
from eval.agent.trajectory import Score, score, summarize
from eval.answering import generate_answer
from eval.pipeline import OWNER, build_index
from eval.run import install_cached_embedder

HERE = Path(__file__).parent
CORPUS = HERE.parent / "corpus"


async def _no_usage(_: Completion) -> None:
    return None


async def run_one(
    db: database.Database,
    kb_id: str,
    q: dict[str, object],
    *,
    include_answer: bool = False,
    include_judge: bool = False,
) -> tuple[
    Score,
    DecisionScore,
    ArgumentScore,
    StopScore,
    list[dict[str, object]],
    list[str],
    CitationScore | None,
    AnswerJudgeResult | None,
    EvidenceScore | None,
]:
    gateway = get_llm()
    assert gateway is not None, "the agent eval needs the platform model (ASKFOLIO_LLM_API_KEY)"
    question = str(q["question"])
    context = await documents.retrieve(db, OWNER, kb_id, question)
    first = [
        tools.Evidence(s.doc_id, s.filename, s.char_start, s.char_end, t)
        for s, t in zip(context.sources, context.texts, strict=True)
    ]
    ctx = await tools.open_context(db, OWNER, kb_id)
    steps: list[dict[str, object]] = []
    found: agent.Found | None = None
    with tracing.span("eval.agent", **{"eval.question_id": str(q["id"])}):
        async for item in agent.research(gateway, ctx, question, first, _no_usage):
            if isinstance(item, agent.Found):
                found = item
            else:
                steps.append(asdict(item))

    evidence = found.evidence if found else []
    docs = [item.filename for item in evidence]
    stop_reason = found.stop_reason if found else "model_error"
    citation_score: CitationScore | None = None
    judge_score: AnswerJudgeResult | None = None
    if include_answer and found is not None:
        answer_context = documents.Context(
            sources=[
                AnswerSource(
                    n=index,
                    doc_id=item.doc_id,
                    filename=item.filename,
                    char_start=item.char_start,
                    char_end=item.char_end,
                )
                for index, item in enumerate(evidence, start=1)
            ],
            texts=[item.text for item in evidence],
        )
        answer_text = await generate_answer(answer_context, question, gateway)
        citation_score = score_citations(
            answer_text, [source.n for source in answer_context.sources]
        )
        if include_judge:
            expected_answer = q.get("expected_answer")
            required_facts = q.get("required_facts")
            if isinstance(expected_answer, str) and isinstance(required_facts, list):
                judge_score = await judge_answer(
                    gateway=gateway,
                    question=question,
                    expected_answer=expected_answer,
                    required_facts=required_facts,
                    answer=answer_text,
                    sources=[
                        {"n": source.n, "filename": source.filename, "text": source_text}
                        for source, source_text in zip(
                            answer_context.sources, answer_context.texts, strict=True
                        )
                    ],
                )

    return (
        score(steps, docs, q),
        score_decisions(steps, q),
        score_argument_validity(steps),
        score_stop_decision(docs, q, stop_reason),
        steps,
        docs,
        citation_score,
        judge_score,
        score_evidence(
            docs,
            q,
            evidence_spans=[
                {
                    "filename": item.filename,
                    "char_start": item.char_start,
                    "char_end": item.char_end,
                }
                for item in evidence
            ],
        ),
    )


async def main(
    with_answers: bool = False,
    with_judge: bool = False,
    dataset: str = "all",
    max_samples: int | None = None,
    output_dir: Path | None = None,
) -> None:
    s = get_settings()
    output_dir = output_dir or Path("artifacts/research-agent-eval")
    output_dir.mkdir(parents=True, exist_ok=True)
    case_output_dir = output_dir / "cases"
    case_output_dir.mkdir(parents=True, exist_ok=True)
    for stale_case in case_output_dir.glob("*.json"):
        stale_case.unlink()
    for stale_report in ("summary.json", "baseline.json", "report.md"):
        stale_path = output_dir / stale_report
        if stale_path.exists():
            stale_path.unlink()

    baseline_questions = [
        json.loads(line)
        for line in (HERE / "questions.jsonl").read_text(encoding="utf-8").splitlines()
        if line.strip()
    ]
    bad_cases = load_bad_cases(
        HERE / "bad_cases.json",
        existing_ids={str(question["id"]) for question in baseline_questions},
    )
    questions = select_samples(
        baseline_questions,
        bad_cases,
        dataset=dataset,
        max_samples=max_samples,
    )
    if not questions:
        raise ValueError(f"no samples selected for dataset={dataset!r}")

    tracing.setup()
    await database.connect(s.mongo_url, "askfolio_eval")
    try:
        db = database.get_db()
        install_cached_embedder()
        corpus = {
            path.name: path.read_text(encoding="utf-8")
            for path in sorted(CORPUS.glob("*.md"))
        }
        kb_id = await build_index(db, corpus)
        rows: list[str] = []
        case_results: list[dict[str, object]] = []
        scores: list[Score] = []
        decision_scores: list[DecisionScore] = []
        argument_scores: list[ArgumentScore] = []
        stop_scores: list[StopScore] = []
        citation_scores: list[CitationScore] = []
        judge_scores: list[AnswerJudgeResult] = []
        evidence_scores: list[EvidenceScore] = []
        bad_case_scores: list[Score] = []
        evidence_rows: list[str] = []
        evidence_span_rows: list[str] = []
        evidence_details: dict[str, list[dict[str, object]]] = {}
        answer_rows: list[str] = []
        judge_rows: list[str] = []
        answer_details: dict[str, dict[str, object]] = {}

        for question in questions:
            annotated = isinstance(question.get("expected_answer"), str) and isinstance(
                question.get("required_facts"), list
            )
            include_answer = with_answers and (not with_judge or annotated)
            sc, decision, arguments, stop, steps, docs, citation, judge, evidence = await run_one(
                db,
                kb_id,
                question,
                include_answer=include_answer,
                include_judge=with_judge,
            )
            case_metadata = question.get("_bad_case")
            dataset_label = (
                f"Bad Case · {case_metadata['failure_mode']}"
                if isinstance(case_metadata, dict)
                else "Baseline"
            )
            case_id = str(question["id"])
            case_record: dict[str, object] = {
                "id": case_id,
                "dataset": dataset_label,
                "question": str(question["question"]),
                "should_abstain": bool(question.get("should_abstain", False)),
                "expected_docs": list(question.get("expected_docs", [])),
                "evidence_docs": docs,
                "score": asdict(sc),
                "decisions": asdict(decision),
                "arguments": asdict(arguments),
                "stop": asdict(stop),
                "evidence": asdict(evidence) if evidence is not None else None,
                "trajectory": steps,
            }
            case_results.append(case_record)
            safe_case_id = re.sub(r"[^A-Za-z0-9._-]", "_", case_id)
            (case_output_dir / f"{safe_case_id}.json").write_text(
                json.dumps(case_record, ensure_ascii=False, indent=2) + "\n",
                encoding="utf-8",
            )
            scores.append(sc)
            if question.get("_bad_case") is not None:
                bad_case_scores.append(sc)
            decision_scores.append(decision)
            argument_scores.append(arguments)
            stop_scores.append(stop)
            if evidence is not None:
                evidence_scores.append(evidence)
                evidence_details[str(question["id"])] = list(evidence.fact_details)
                coverage = (
                    "N/A" if evidence.coverage_rate is None else f"{evidence.coverage_rate:.0%}"
                )
                evidence_rows.append(
                    f"| {question['id']} | {evidence.supported_facts}/{evidence.required_facts} | "
                    f"{coverage} | {evidence.unsupported_facts} |"
                )
                span_coverage = (
                    "N/A"
                    if evidence.span_coverage_rate is None
                    else f"{evidence.span_coverage_rate:.0%}"
                )
                evidence_span_rows.append(
                    f"| {question['id']} | {evidence.span_supported_facts}/"
                    f"{evidence.span_annotated_facts} | {span_coverage} |"
                )
            path = " → ".join(
                str(step.get("tool") or step["kind"]) for step in steps
            )
            case_metadata = question.get("_bad_case")
            dataset_label = (
                f"Bad Case · {case_metadata['failure_mode']}"
                if isinstance(case_metadata, dict)
                else "Baseline"
            )
            rows.append(
                f"| {question['id']} | {dataset_label} | {'✓' if sc.success else '✗'} | {sc.tools} | "
                f"{sc.found_docs}/{sc.expected_docs} | {sc.tool_errors} | "
                f"{sc.repeat_calls} | {sc.failure or ''} | "
                f"{'✓' if decision.compliance else '✗' if decision.compliance is False else '—'} | {path} |"
            )
            if citation is not None:
                citation_scores.append(citation)
                answer_details[str(question["id"])] = asdict(citation)
                validity = (
                    "N/A"
                    if citation.reference_validity_rate is None
                    else f"{citation.reference_validity_rate:.0%}"
                )
                coverage = (
                    "N/A" if citation.coverage_rate is None else f"{citation.coverage_rate:.0%}"
                )
                answer_rows.append(
                    f"| {question['id']} | {citation.citations} | "
                    f"{citation.invalid_citations} | {validity} | "
                    f"{citation.cited_units}/{citation.citation_units} | {coverage} |"
                )
                if judge is not None:
                    judge_scores.append(judge)
                    answer_details[str(question["id"])]["judge"] = judge.model_dump()
                    judge_rows.append(
                        f"| {question['id']} | {judge.correctness.score} | "
                        f"{judge.completeness.score} | {judge.faithfulness.score} | "
                        f"{judge.citation_accuracy.score} | "
                        f"{sum(fact.covered for fact in judge.facts)}/{len(judge.facts)} |"
                    )
                # 平台模型限速：避免连续请求触发限流
                await asyncio.sleep(4)
            elif with_answers:
                reason = "未标注，跳过 Judge" if with_judge and not annotated else "Agent 未返回证据"
                answer_rows.append(f"| {question['id']} | — | — | — | — | {reason} |")

        summary = summarize(scores)
        summary["metadata"] = {
            "generated_at": datetime.now(UTC).isoformat(),
            "commit": os.environ.get("GITHUB_SHA"),
            "workflow_run_id": os.environ.get("GITHUB_RUN_ID"),
            "dataset": dataset,
            "max_samples": max_samples,
            "model_provider": s.llm_provider,
            "model": s.llm_model,
            "embedding_provider": s.embedding_provider,
            "embedding_model": s.embedding_model,
            "answers_enabled": with_answers,
            "judge_enabled": with_judge,
        }
        summary["case_files"] = [
            {
                "id": str(case["id"]),
                "dataset": str(case["dataset"]),
                "path": f"cases/{re.sub(r'[^A-Za-z0-9._-]', '_', str(case['id']))}.json",
            }
            for case in case_results
        ]
        bad_case_metrics = summarize(bad_case_scores)
        if not bad_case_scores:
            bad_case_metrics["success_rate"] = None
        summary["bad_cases"] = {
            "count": len(bad_case_scores),
            "metrics": bad_case_metrics,
        }
        summary["evidence"] = summarize_evidence(evidence_scores)
        summary["abstention"] = summarize_abstention(case_results)
        summary["evidence_details"] = evidence_details
        summary["decisions"] = summarize_decisions(
            decision_scores, argument_scores, stop_scores
        )
        if with_answers:
            summary["answers"] = summarize_citations(citation_scores)
            summary["answer_details"] = answer_details
        if with_judge:
            summary["answer_judges"] = summarize_judges(judge_scores)

        summary_json = json.dumps(summary, ensure_ascii=False, indent=2) + "\n"
        (output_dir / "summary.json").write_text(summary_json, encoding="utf-8")
        # Keep the historical filename for scripts that consumed the old report.
        (output_dir / "baseline.json").write_text(summary_json, encoding="utf-8")
        doc_recall = summary["doc_recall"]
        doc_recall_label = "N/A" if doc_recall is None else f"{doc_recall:.0%}"
        bad_case_success_rate = (
            "N/A"
            if not bad_case_scores
            else f"{summary['bad_cases']['metrics']['success_rate']:.0%}"
        )
        report = [
            "# Research Agent 回归评测报告",
            "",
            f"- 运行时间：`{summary['metadata']['generated_at']}`",
            f"- Commit：`{summary['metadata']['commit'] or 'local'}`",
            f"- 数据集：`{dataset}`，样本数 {summary['questions']}，模型：`{s.llm_provider}/{s.llm_model}`",
            f"- Embedding：`{s.embedding_provider}/{s.embedding_model}`",
            f"- 最终答案生成：{'开启' if with_answers else '关闭'}；LLM Judge：{'开启' if with_judge else '关闭'}",
            "",
            f"- 统计：成功率 {summary['success_rate']:.0%}，高效率 {summary['efficient_rate']:.0%}，"
            f"平均工具次数 {summary['avg_tools']}，文档召回 {doc_recall_label}",
            f"- 工具尝试 {summary['total_tools']} 次，非重复分发 {summary['tool_dispatch_attempts']} 次，"
            f"工具错误 {summary['tool_errors']} 次（错误率 {summary['tool_error_rate']:.1%}），"
            f"重复调用率 {summary['repeat_call_rate']:.1%}，触发上限比例 {summary['limit_rate']:.1%}",
            f"- 工具策略符合率 {summary['decisions']['tool_policy_compliance_rate']}, "
            f"工具调用符合率 {summary['decisions']['tool_policy_call_rate']}, "
            f"参数 Schema 有效率 {summary['decisions']['argument_schema_validity_rate']}, "
            f"停止决策准确率 {summary['decisions']['stop_decision_accuracy']}",
            f"- 失败原因：{summary['failures']}",
            f"- Bad Case 回归：{summary['bad_cases']['count']} 条，"
            f"成功率 {bad_case_success_rate}",
            "",
            "| 题 | 样本集 | 成功 | 工具次数 | 找到的文档 | 工具错误 | 重复调用 | 失败原因 | 工具策略 | 路线 |",
            "|---|---|---|---|---|---|---|---|---|---|",
            *rows,
            "",
        ]
        abstention_summary = summary["abstention"]
        report += [
            "## Abstention / Premature Stop（拒答与提前停止）",
            "",
            "- 本节只评估证据检索与 Agent 停止决策，不判断最终自然语言答案是否真正回答问题。",
            f"- 正确拒答：{abstention_summary['correct_abstentions']}/{abstention_summary['abstention_cases']}，"
            f"正确拒答率：{abstention_summary['correct_abstention_rate']}",
            f"- 拒答样本出现证据：{abstention_summary['abstentions_with_evidence']}；"
            f"未能自然完成拒答：{abstention_summary['abstentions_not_completed']}",
            f"- 可回答样本：{abstention_summary['answerable_cases']}，停止决策评估覆盖率：{abstention_summary['answerable_stop_evaluation_rate']}；"
            f"自然停止评估数：{abstention_summary['answerable_stops_evaluated']}，"
            f"未评估：{abstention_summary['answerable_stops_skipped']} "
            f"（原因：{abstention_summary['answerable_stops_skipped_by_reason']}），"
            f"证据完整：{abstention_summary['answerable_complete_stops']}，"
            f"提前停止：{abstention_summary['answerable_premature_stops']}，"
            f"提前停止率：{abstention_summary['premature_stop_rate']}",
            "- “有证据但最终答案未回答”属于答案生成质量，当前确定性轨迹指标不评估该项；需结合显式答案生成 / Judge 评测。",
            "",
        ]
        evidence_summary = summary["evidence"]
        report += [
            "## Evidence / Fact Coverage（支持文档覆盖代理指标）",
            "",
            "- 对每个必需事实，检查其人工标注的 supporting_docs 中是否至少有一份进入 Agent 最终证据池。该指标是文档级代理，不证明具体证据片段在语义上蕴含该事实。",
            f"- 已评估事实：{evidence_summary['supported_facts']}/{evidence_summary['required_facts']}，支持文档覆盖率：{evidence_summary['supporting_doc_coverage_rate']}",
            "",
            "| 题 | 已覆盖事实 | 覆盖率 | 未覆盖事实 |",
            "|---|---:|---:|---:|",
            *evidence_rows,
            "",
            "## Evidence Span Coverage（原文区间覆盖试点）",
            "",
            "- 仅统计提供 supporting_spans 人工标注的事实；当最终 Evidence 中同一文档的字符区间完整包含标注区间时，视为覆盖。该指标验证原文片段是否被取回，不代表语义蕴含或答案正确。",
            f"- 已标注事实：{evidence_summary['span_annotated_facts']}，已覆盖：{evidence_summary['span_supported_facts']}，区间覆盖率：{evidence_summary['evidence_span_coverage_rate']}",
            "",
            "| 题 | 已覆盖区间事实 | 覆盖率 |",
            "|---|---:|---:|",
            *evidence_span_rows,
            "",
        ]
        if with_answers:
            answer_summary = summary["answers"]
            report += [
                "## 最终答案引用结构",
                "",
                "- 本节只评估引用编号是否对应本次 Sources，以及正文引用覆盖；不判断引用是否语义支持论断。",
                f"- 已生成答案：{answer_summary['answers_evaluated']}，"
                f"引用编号有效率：{answer_summary['reference_validity_rate']}，"
                f"正文引用覆盖率：{answer_summary['coverage_rate']}",
                "",
                "| 题 | 引用数 | 无效引用 | 编号有效率 | 有效引用正文单元 | 正文覆盖率 |",
                "|---|---:|---:|---:|---:|---:|",
                *answer_rows,
                "",
            ]

        if with_judge:
            judge_summary = summary["answer_judges"]
            report += [
                "## LLM Judge 语义评测",
                "",
                "- 仅对带有人工 expected_answer / required_facts 标注的样本评分；各维度 1–5 分，不合成为总分。",
                f"- 已评答案：{judge_summary['answers_judged']}，事实覆盖率：{judge_summary['fact_coverage_rate']}，未支持声明数：{judge_summary['unsupported_claims']}",
                "",
                "| 题 | Correctness | Completeness | Faithfulness | Citation Accuracy | 必需事实覆盖 |",
                "|---|---:|---:|---:|---:|---:|",
                *judge_rows,
                "",
            ]

        report_text = "\n".join(report) + "\n"
        (output_dir / "report.md").write_text(report_text, encoding="utf-8")
        print(report_text)
    finally:
        tracing.shutdown()
        await database.disconnect()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Askfolio Research Agent evaluation")
    parser.add_argument(
        "--answers",
        action="store_true",
        help="also generate final answers and evaluate citation structure (additional model cost)",
    )
    parser.add_argument(
        "--judge",
        action="store_true",
        help="also run LLM Judge on annotated answers (two additional model calls per annotated question)",
    )
    parser.add_argument(
        "--dataset",
        choices=("baseline", "bad_cases", "all"),
        default="all",
        help="which Research Agent regression dataset to run",
    )
    parser.add_argument(
        "--max-samples",
        type=int,
        default=None,
        help="optional positive limit; selects the first N samples in dataset order",
    )
    parser.add_argument(
        "--output-dir",
        type=Path,
        default=Path("artifacts/research-agent-eval"),
        help="directory for summary.json, report.md, and per-case trajectory files",
    )
    args = parser.parse_args()
    asyncio.run(
        main(
            args.answers or args.judge,
            args.judge,
            args.dataset,
            args.max_samples,
            args.output_dir,
        )
    )
