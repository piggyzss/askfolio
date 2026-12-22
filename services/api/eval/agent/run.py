"""跑一遍智能体的轨迹评测: 每道题让智能体式检索真的查一遍, 看它怎么查的、找全了没有、在哪一步走偏.

运行 (在 services/api 下; **会调平台的模型, 花钱**, 每道题约 3–6 次调用):
    uv run python -m eval.agent.run

流程:
  1. 用和 RAG 评测同一份语料 (eval/corpus/) 建索引 (eval/pipeline.py 的 build_index, 单独的 askfolio_eval 库)
  2. 每道题: 先检索一次 (和线上一样), 交给智能体 (app/modules/ask/agent/graph.py 的 research) 接着查
  3. 读出「查找过程」的每一步和最后的证据池, 用 trajectory.py 打分: 成功、高效、工具次数、文档召回、失败原因
  4. 写报告 eval/agent/report.md 和 eval/agent/baseline.json; 改了提示词 / 工具 / 上限以后再跑一遍, git diff 看变化

追踪 (ASKFOLIO_TRACING) 开着的话, 每道题的完整轨迹也会发到 Langfuse, 可以一步步回放失败的那几道.
"""

import asyncio
import json
from dataclasses import asdict
from pathlib import Path

from app.core import db as database
from app.core import tracing
from app.core.config import get_settings
from app.llm import get_llm
from app.llm.types import Completion
from app.modules.ask.agent import graph as agent
from app.modules.documents import api as documents
from app.modules.tools import api as tools

from eval.agent.decisions import (
    ArgumentScore,
    DecisionScore,
    StopScore,
    score_argument_validity,
    score_decisions,
    score_stop_decision,
    summarize_decisions,
)
from eval.agent.trajectory import Score, score, summarize
from eval.pipeline import OWNER, build_index
from eval.run import install_cached_embedder

HERE = Path(__file__).parent
CORPUS = HERE.parent / "corpus"


async def _no_usage(_: Completion) -> None:
    return None


async def run_one(
    db: database.Database, kb_id: str, q: dict[str, object]
) -> tuple[Score, DecisionScore, ArgumentScore, StopScore, list[dict[str, object]]]:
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
    docs = [e.filename for e in (found.evidence if found else [])]
    stop_reason = found.stop_reason if found else "model_error"
    return (
        score(steps, docs, q),
        score_decisions(steps, q),
        score_argument_validity(steps),
        score_stop_decision(docs, q, stop_reason),
        steps,
    )


async def main() -> None:
    s = get_settings()
    tracing.setup()
    await database.connect(s.mongo_url, "askfolio_eval")
    db = database.get_db()
    install_cached_embedder()
    corpus = {p.name: p.read_text(encoding="utf-8") for p in sorted(CORPUS.glob("*.md"))}
    kb_id = await build_index(db, corpus)
    questions = [
        json.loads(line)
        for line in (HERE / "questions.jsonl").read_text().splitlines()
        if line.strip()
    ]

    rows = []
    scores = []
    decision_scores = []
    argument_scores = []
    stop_scores = []
    for q in questions:
        sc, decision, arguments, stop, steps = await run_one(db, kb_id, q)
        scores.append(sc)
        decision_scores.append(decision)
        argument_scores.append(arguments)
        stop_scores.append(stop)
        path = " → ".join(f"{st.get('tool') or st['kind']}" for st in steps)
        rows.append(
            f"| {q['id']} | {'✓' if sc.success else '✗'} | {sc.tools} | "
            f"{sc.found_docs}/{sc.expected_docs} | {sc.tool_errors} | "
            f"{sc.repeat_calls} | {sc.failure or ''} | "
            f"{'✓' if decision.compliance else '✗' if decision.compliance is False else '—'} | {path} |"
        )
    summary = summarize(scores)
    summary["decisions"] = summarize_decisions(decision_scores, argument_scores, stop_scores)
    (HERE / "baseline.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2) + "\n")
    doc_recall = summary["doc_recall"]
    doc_recall_label = "N/A" if doc_recall is None else f"{doc_recall:.0%}"
    report = [
        "# 智能体轨迹评测报告",
        "",
        f"- 模型：`{s.llm_model}`，题数 {summary['questions']}",
        f"- 成功率 {summary['success_rate']:.0%}，高效率 {summary['efficient_rate']:.0%}，"
        f"平均工具次数 {summary['avg_tools']}，文档召回 {doc_recall_label}",
        f"- 工具错误率 {summary['tool_error_rate']:.1%}，重复调用率 "
        f"{summary['repeat_call_rate']:.1%}，触发上限比例 {summary['limit_rate']:.1%}",
        f"- 工具策略符合率 {summary['decisions']['tool_policy_compliance_rate']}, "
        f"工具调用符合率 {summary['decisions']['tool_policy_call_rate']}, "
        f"参数 Schema 有效率 {summary['decisions']['argument_schema_validity_rate']}, "
        f"停止决策准确率 {summary['decisions']['stop_decision_accuracy']}",
        f"- 失败原因：{summary['failures']}",
        "",
        "| 题 | 成功 | 工具次数 | 找到的文档 | 工具错误 | 重复调用 | 失败原因 | 工具策略 | 路线 |",
        "|---|---|---|---|---|---|---|---|---|",
        *rows,
        "",
    ]
    (HERE / "report.md").write_text("\n".join(report))
    print("\n".join(report))
    tracing.shutdown()
    await database.disconnect()


if __name__ == "__main__":
    asyncio.run(main())
