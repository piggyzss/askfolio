"""跑一遍 RAG 评测 (现在的配置), 打印报告并写到 eval/report.md.

运行 (在 services/api 下):
    uv run python -m eval.run              只评检索 (不调回答模型; embedding, 重排都有缓存)
    uv run python -m eval.run --answers    再让模型真的回答一遍, 评引用和拒答 (每题调一次模型)
    uv run python -m eval.matrix           对比多种切分 × 检索方案 (Day 8), 写到 eval/matrix.md

流程:
  1. 在单独的库 askfolio_eval 里, 用和线上一样的流水线 (上传 → worker 切分 → 算向量)
     把 corpus/ 索引一遍. 每次都清空重建; 向量缓存在 eval/.cache/ (不进 git)
  2. 每个问题: 两路候选 (向量 + 关键词) → 按现在的配置走门槛, 融合, 重排 → 组装上下文
  3. 算指标, 原题 (Day 7 的 33 题) 和难题 (Day 8 补的) 分开统计:
     检索      Recall@1/3/5, MRR (按门槛之后的最终排名)   "找到了没有"
     拒答      不同阈值下, "该答 / 不该答" 判断对了多少      "阈值定在哪"
     上下文    不同 top_k × 预算下, 答案进没进送给模型的段落   "找到的进上下文了没有"
     回答      (--answers) 引用率, 引用准确率, 拒答率           "进了上下文模型用了没有"
"""

import argparse
import asyncio
import json
import os
import time
from collections.abc import Sequence
from pathlib import Path

# 必须在读配置之前: 评测用单独的库, 不碰开发库里的数据
os.environ["ASKFOLIO_DB_NAME"] = "askfolio_eval"

from app import db as database  # noqa: E402
from app.config import get_settings  # noqa: E402
from app.errors import LLMUnavailableError  # noqa: E402
from app.llm import ChatMessage, TextDelta, embeddings, get_llm  # noqa: E402
from app.llm.rerank import get_reranker  # noqa: E402
from app.models import AnswerPreferences  # noqa: E402
from app.repositories import chunks as chunk_repo  # noqa: E402
from app.services.ask import build_system_prompt, build_user_message  # noqa: E402
from app.services.retriever import Context  # noqa: E402

from eval import metrics  # noqa: E402
from eval.dataset import ROOT, load_corpus, load_questions  # noqa: E402
from eval.pipeline import (  # noqa: E402
    CACHE_DIR,
    CachedEmbedder,
    CachedReranker,
    Outcome,
    Retrieved,
    Summary,
    Variant,
    build_index,
    by_set,
    pct,
    retrieve,
    run_variant,
)

THRESHOLDS = [round(0.50 + 0.02 * i, 2) for i in range(12)]  # 0.50 ... 0.72
TOP_KS = (5, 8, 12)
BUDGETS = (3000, 5000, 8000, 12000)
ANSWERS = CACHE_DIR / "answers.json"
REPORT = ROOT / "report.md"
BASELINE = ROOT / "baseline.json"


def current_variant() -> Variant:
    s = get_settings()
    rerank = s.rerank_provider != "none"
    scope = "问题" if s.retrieval_min_score_scope == "question" else "子块"
    name = f"{s.retrieval_mode} · 阈值按{scope}"
    if rerank:
        name += f" · 重排 {s.rerank_provider}"
    if s.retrieval_exact_match:
        name += " · 标识符放行"
    return Variant(
        name, s.retrieval_mode, s.retrieval_min_score_scope, rerank, s.retrieval_exact_match
    )


def install_cached_embedder() -> CachedEmbedder:
    """评测和索引流水线 (indexing.py 调 embeddings.get_embedder()) 都走带缓存的 embedder."""
    s = get_settings()
    inner = embeddings.get_embedder()
    if inner is None:
        raise SystemExit("eval needs an embedding key (see .env.example)")
    cached = CachedEmbedder(inner, f"{s.embedding_model}:{s.embedding_dimensions}")
    embeddings.get_embedder = lambda: cached  # type: ignore[assignment]
    return cached


def cached_reranker(provider: str | None = None) -> CachedReranker | None:
    """平台配置的重排器 (或指定的服务商), 包一层缓存. 没配 / 缺 key 时 None."""
    s = get_settings()
    if provider is not None:
        s.rerank_provider = provider  # type: ignore[assignment]
    get_reranker.cache_clear()
    inner = get_reranker()
    if inner is None:
        return None
    # LLM 打分占用回答模型每分钟的请求数: 歇得久一点; 专用接口限得松
    return CachedReranker(inner, pause=4.0 if s.rerank_provider == "llm" else 0.5)


async def answer(context: Context, question: str) -> str:
    """让平台的模型按线上同样的提示词回答一遍. 被限流就等一会儿再试."""
    gateway = get_llm()
    if gateway is None:
        raise SystemExit("--answers needs the platform LLM key (ASKFOLIO_LLM_API_KEY)")
    for attempt in range(4):
        try:
            parts: list[str] = []
            async for event in gateway.stream(
                system=build_system_prompt(AnswerPreferences()),
                messages=[ChatMessage("user", build_user_message(context, question))],
            ):
                if isinstance(event, TextDelta):
                    parts.append(event.text)
            return "".join(parts)
        except LLMUnavailableError:
            await asyncio.sleep(20 * (attempt + 1))
    raise SystemExit("LLM kept failing; try again later")


def summary_lines(sets: dict[str, Summary]) -> list[str]:
    out = []
    for label, sm in sets.items():
        if not sm.questions:
            continue
        recall = "，".join(f"R@{k} {pct(v)}" for k, v in sm.recall.items())
        out.append(
            f"- **{label}**（{sm.questions} 题）：{recall}，MRR {sm.mrr:.3f}，"
            f"答案进上下文 {pct(sm.context)}，该不该答判断对 {pct(sm.gate)}"
            + (f"，重排平均 {sm.rerank_ms:.0f}ms" if sm.rerank_ms is not None else "")
        )
    return out


def miss_lines(outcomes: Sequence[Outcome], retrieved: dict[str, Retrieved]) -> list[str]:
    """答案排在第 3 名以后, 或者没进上下文的题: 每题一行, 方便逐个看原因."""
    out = []
    for o in outcomes:
        q = o.question
        if q.gold is None or (o.rank is not None and o.rank <= 3 and o.in_context):
            continue
        r = retrieved[q.id]
        gold = q.gold
        gold_score = next(
            (
                c.score
                for c in r.vector
                if (p := r.parents.get((c.doc_id, c.parent_seq)))
                and metrics.covers(metrics.Span(r.names[c.doc_id], p.char_start, p.char_end), gold)
            ),
            None,
        )
        tag = "难题" if q.hard else "原题"
        out.append(
            f"- `{q.id}`（{tag}，{q.question}）：答案排第 {o.rank or '—（没找到）'}，"
            f"{'进了' if o.in_context else '没进'}上下文；向量最高分 {o.top_score:.3f}，"
            f"答案所在子块的向量分 {f'{gold_score:.3f}' if gold_score is not None else '不在前 20'}"
        )
    return out or ["- 没有"]


async def main(with_answers: bool) -> None:
    s = get_settings()
    embedder = install_cached_embedder()
    variant = current_variant()
    reranker = cached_reranker() if variant.rerank else None
    if variant.rerank and reranker is None:
        raise SystemExit(f"rerank_provider={s.rerank_provider} but no key / LLM configured")

    corpus = load_corpus()
    questions = load_questions(corpus)
    await database.connect(s.mongo_url, s.db_name)
    db = database.get_db()
    started = time.monotonic()
    kb_id = await build_index(db, corpus)
    chunks = await db[chunk_repo.CHILDREN].count_documents({})

    retrieved: dict[str, Retrieved] = {}
    outcomes: list[Outcome] = []
    grid: dict[tuple[int, int], list[Outcome]] = {(k, b): [] for k in TOP_KS for b in BUDGETS}
    gen_rows: list[str] = []
    gen = {"answered": 0, "cited": 0, "correct": 0, "refused": 0, "none": 0}
    answers: list[dict[str, str]] = []  # 模型的原始回答, 写到 .cache/answers.json, 排查用

    for q in questions:
        r = retrieved[q.id] = await retrieve(db, kb_id, embedder, q.question)
        o = await run_variant(
            q,
            r,
            variant,
            min_score=s.retrieval_min_score,
            top_k=s.retrieval_top_k,
            budget=s.context_max_tokens,
            reranker=reranker,
        )
        outcomes.append(o)
        for k, b in grid:
            grid[(k, b)].append(
                await run_variant(
                    q,
                    r,
                    variant,
                    min_score=s.retrieval_min_score,
                    top_k=k,
                    budget=b,
                    reranker=reranker,
                )
            )

        if with_answers:
            text = await answer(o.context, q.question)
            answers.append({"id": q.id, "question": q.question, "answer": text})
            tag = "（难题）" if q.hard else ""
            if q.gold is None:
                refused = metrics.is_refusal(text)
                gen["none"] += 1
                gen["refused"] += refused
                gen_rows.append(f"- `{q.id}`{tag}：{'拒答 ✓' if refused else '当成有答案回答了 ✗'}")
            else:
                cited = bool(metrics.cited_numbers(text))
                ok = metrics.citation_correct(text, o.spans, q.gold)
                gen["answered"] += 1
                gen["cited"] += cited
                gen["correct"] += ok
                gen_rows.append(
                    f"- `{q.id}`{tag}："
                    + ("引用正确 ✓" if ok else "有引用但没指到答案 ✗" if cited else "没有引用 ✗")
                )
            await asyncio.sleep(4)  # 免费层每分钟的请求数有限, 别连着打

    await database.disconnect()

    sets = by_set(outcomes)
    top_yes = [o.top_score for o in outcomes if o.question.gold]
    top_no = [o.top_score for o in outcomes if o.question.gold is None]
    best_t = metrics.best_threshold(top_yes, top_no, THRESHOLDS)
    summary: dict[str, object] = {
        "config": {
            "embedding": s.embedding_model,
            "chunk": [s.chunk_parent_max_tokens, s.chunk_child_max_tokens],
            "context_headers": s.chunk_context_headers,
            "variant": variant.name,
            "top_k": s.retrieval_top_k,
            "min_score": s.retrieval_min_score,
            "budget": s.context_max_tokens,
        },
        "chunks": chunks,
        **{label: sm.as_dict() for label, sm in sets.items()},
        "threshold": {"current": s.retrieval_min_score, "best": best_t},
    }
    if with_answers:
        summary["answers"] = {
            "citation_rate": round(gen["cited"] / gen["answered"], 3),
            "citation_accuracy": round(gen["correct"] / gen["answered"], 3),
            "refusal_rate": round(gen["refused"] / gen["none"], 3),
        }

    answerable = [q for q in questions if q.gold]
    lines = [
        "# RAG 评测报告",
        "",
        f"- 语料：{len(corpus)} 篇文档，{chunks} 个子块；问题：{len(questions)} 个"
        f"（原题 {sum(not q.hard for q in questions)}，难题 {sum(q.hard for q in questions)}；"
        f"有答案 {len(answerable)}，没答案 {len(questions) - len(answerable)}）",
        f"- 配置：embedding `{s.embedding_model}`，切分 {s.chunk_parent_max_tokens}/"
        f"{s.chunk_child_max_tokens}"
        + ("（带上下文标签）" if s.chunk_context_headers else "")
        + f"，检索 {variant.name}，top_k={s.retrieval_top_k}，阈值 {s.retrieval_min_score}，"
        f"上下文预算 {s.context_max_tokens} token",
        f"- 用时 {time.monotonic() - started:.0f}s",
        "",
        "## 总览",
        "",
        *summary_lines(sets),
        "",
        "## 检索：答案排在第 3 名以后，或者没进上下文的题",
        "",
        *miss_lines(outcomes, retrieved),
        "",
        "## 拒答：阈值定在哪（看每题的向量最高分）",
        "",
        f"- 有答案的问题，最高分：{min(top_yes):.3f} – {max(top_yes):.3f}",
        f"- 没答案的问题，最高分：{min(top_no):.3f} – {max(top_no):.3f}",
        *[
            f"- 阈值 {t:.2f}：判断准确率 {pct(metrics.threshold_accuracy(top_yes, top_no, t))}"
            + ("（现在）" if abs(t - s.retrieval_min_score) < 1e-9 else "")
            + ("（最好）" if t == best_t else "")
            for t in THRESHOLDS
        ],
        "",
        "## 上下文：答案进没进送给模型的段落（全部有答案的题）",
        "",
        *[
            f"- top_k={k}："
            + "，".join(f"预算 {b} → {pct(by_set(grid[(k, b)])['全部'].context)}" for b in BUDGETS)
            for k in TOP_KS
        ],
    ]
    if with_answers:
        a = summary["answers"]
        assert isinstance(a, dict)
        lines += [
            "",
            "## 回答：模型用了没有（现在的设置，真实调用一遍）",
            "",
            f"- 引用率（有答案的问题里，回答标了 [n] 的比例）：{pct(a['citation_rate'])}",
            f"- 引用准确率（标的段落里真有答案的比例）：{pct(a['citation_accuracy'])}",
            f"- 拒答率（没答案的问题里，回答明确说没找到的比例）：{pct(a['refusal_rate'])}",
            "",
            *gen_rows,
        ]
    if answers:
        CACHE_DIR.mkdir(exist_ok=True)
        ANSWERS.write_text(json.dumps(answers, ensure_ascii=False, indent=2))
    report = "\n".join(lines) + "\n"
    print(report)
    REPORT.write_text(report)
    BASELINE.write_text(json.dumps(summary, ensure_ascii=False, indent=2) + "\n")
    print(f"wrote {REPORT.relative_to(Path.cwd())} and {BASELINE.relative_to(Path.cwd())}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Askfolio RAG evaluation")
    parser.add_argument(
        "--answers", action="store_true", help="also ask the LLM and score citations / refusals"
    )
    asyncio.run(main(parser.parse_args().answers))
