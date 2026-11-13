"""跑一遍 RAG 评测, 打印报告并写到 eval/report.md.

运行 (在 services/api 下):
    uv run python -m eval.run              只评检索 (不调回答模型; embedding 有缓存)
    uv run python -m eval.run --answers    再让模型真的回答一遍, 评引用和拒答 (每题调一次模型)

流程:
  1. 在单独的库 askfolio_eval 里, 用和线上一样的流水线 (上传 → worker 切分 → 算向量)
     把 corpus/ 索引一遍.
     每次都清空重建 (几秒); 向量缓存在 eval/.cache/ (不进 git): 内容没变就不再调 embedding 接口
  2. 每个问题: 算问题向量 → 检索前 20 个子块 (不设阈值) → 看答案所在的父块排第几
  3. 算指标:
     检索      Recall@1/3/5/8, MRR                        "找到了没有"
     拒答      不同阈值下, "该答 / 不该答" 判断对了多少      "阈值定在哪"
     上下文    不同 top_k × 预算下, 答案进没进送给模型的段落   "找到的进上下文了没有"
     回答      (--answers) 引用率, 引用准确率, 拒答率           "进了上下文模型用了没有"

用的是 config 里现在的设置 (retrieval_top_k, retrieval_min_score, context_max_tokens), 报告里写明.
"""

import argparse
import asyncio
import hashlib
import json
import os
import time
from collections.abc import Sequence
from datetime import timedelta
from pathlib import Path

# 必须在读配置之前: 评测用单独的库, 不碰开发库里的数据
os.environ["ASKFOLIO_DB_NAME"] = "askfolio_eval"

from app import db as database  # noqa: E402
from app.config import get_settings  # noqa: E402
from app.errors import LLMUnavailableError  # noqa: E402
from app.llm import ChatMessage, TextDelta, embeddings, get_llm  # noqa: E402
from app.llm.embeddings import Embedder, Vector  # noqa: E402
from app.models import AnswerPreferences, AnswerSource, KnowledgeBaseCreate  # noqa: E402
from app.rag.composer import Hit, ParentKey, compose  # noqa: E402
from app.rag.types import Chunk  # noqa: E402
from app.repositories import chunks as chunk_repo  # noqa: E402
from app.repositories import documents as doc_repo  # noqa: E402
from app.services import documents as doc_service  # noqa: E402
from app.services import knowledge_bases as kb_service  # noqa: E402
from app.services import worker  # noqa: E402
from app.services.ask import build_system_prompt, build_user_message  # noqa: E402
from app.services.retriever import Context  # noqa: E402

from eval import metrics  # noqa: E402
from eval.dataset import ROOT, load_corpus, load_questions  # noqa: E402
from eval.metrics import Span  # noqa: E402

OWNER = "eval:owner"
SEARCH_LIMIT = 20  # 检索指标看前 20 个, 比线上的 top_k 多, 才能看出 "放宽 top_k 有没有用"
RECALL_KS = (1, 3, 5, 8)
THRESHOLDS = [round(0.50 + 0.02 * i, 2) for i in range(12)]  # 0.50 ... 0.72
TOP_KS = (5, 8, 12)
BUDGETS = (3000, 5000, 8000, 12000)
CACHE = ROOT / ".cache" / "embeddings.json"
ANSWERS = ROOT / ".cache" / "answers.json"
REPORT = ROOT / "report.md"
BASELINE = ROOT / "baseline.json"


class CachedEmbedder:
    """在真实的 embedder 外面包一层文件缓存: 同一个模型, 同一段文字, 只算一次.

    评测每次都重建索引, 不缓存的话每跑一次都要把几百个子块重新算一遍
    (免费层每分钟 100 段, 要好几分钟).
    """

    def __init__(self, inner: Embedder, key: str) -> None:
        self._inner = inner
        self._key = key  # 模型名 + 维数: 换了模型, 旧的向量自然对不上, 不会被误用
        self._cache: dict[str, Vector] = json.loads(CACHE.read_text()) if CACHE.exists() else {}

    def _hash(self, text: str) -> str:
        return hashlib.sha256(f"{self._key}\n{text}".encode()).hexdigest()

    async def embed(self, texts: Sequence[str], *, patient: bool = False) -> list[Vector]:
        keys = [self._hash(t) for t in texts]
        missing = [t for t, k in zip(texts, keys, strict=True) if k not in self._cache]
        if missing:
            # 评测不着急: 被限流就等 (patient), 不要中途失败
            vectors = await self._inner.embed(missing, patient=True)
            for t, v in zip(missing, vectors, strict=True):
                self._cache[self._hash(t)] = v
            CACHE.parent.mkdir(exist_ok=True)
            CACHE.write_text(json.dumps(self._cache))
        return [self._cache[k] for k in keys]


async def build_index(db: database.Database, corpus: dict[str, str]) -> str:
    """清空评测库, 建一个知识库, 把 corpus 传上去, 让 worker 处理完. 返回知识库 id."""
    for name in await db.list_collection_names():
        await db.drop_collection(name)
    from app.repositories import ensure_all_indexes

    await ensure_all_indexes(db)
    kb = await kb_service.create(db, OWNER, KnowledgeBaseCreate(name="eval corpus"))
    s = get_settings()
    for name, text in corpus.items():
        await doc_service.upload(
            db, OWNER, kb.id, name, text.encode(), max_bytes=s.max_upload_bytes
        )
    while await worker.run_once(db, worker_id="eval", lease=timedelta(minutes=30)):
        pass
    return kb.id


async def search(
    db: database.Database, kb_id: str, embedder: Embedder, question: str
) -> tuple[list[Hit], dict[ParentKey, Chunk], dict[str, str]]:
    """一个问题的检索结果: 前 SEARCH_LIMIT 个子块 (按分数), 它们的父块, 文档 id → 文件名."""
    [query] = await embedder.embed([question])
    hits = await chunk_repo.search_local(db, OWNER, kb_id, query, limit=SEARCH_LIMIT)
    parents = await chunk_repo.get_parents(db, ((h.doc_id, h.parent_seq) for h in hits))
    names = await doc_repo.filenames(db, list({h.doc_id for h in hits}))
    return hits, parents, names


def hit_span(h: Hit, parents: dict[ParentKey, Chunk], names: dict[str, str]) -> Span:
    """一个命中的子块所在父块的区间."""
    p = parents[(h.doc_id, h.parent_seq)]
    return Span(names[h.doc_id], p.char_start, p.char_end)


def ranked_spans(
    hits: list[Hit], parents: dict[ParentKey, Chunk], names: dict[str, str]
) -> list[Span]:
    """命中按分数排, 换成它们的父块区间 (同一个父块只算一次, 排在它第一次出现的位置)."""
    seen: set[ParentKey] = set()
    out: list[Span] = []
    for h in hits:
        key = (h.doc_id, h.parent_seq)
        if key in seen or key not in parents:
            continue
        seen.add(key)
        out.append(hit_span(h, parents, names))
    return out


def context_for(
    hits: list[Hit],
    parents: dict[ParentKey, Chunk],
    names: dict[str, str],
    *,
    top_k: int,
    min_score: float,
    budget: int,
) -> tuple[list[Span], Context]:
    """和线上 retriever 一样的组装: 前 top_k 个, 过阈值, 按预算装父块.

    返回段落区间和送给模型的上下文.
    """
    kept = [h for h in hits[:top_k] if h.score >= min_score]
    passages = compose(kept, parents, max_tokens=budget)
    spans = [Span(names[p.doc_id], p.char_start, p.char_end) for p in passages]
    context = Context(
        sources=[
            AnswerSource(
                n=p.n,
                doc_id=p.doc_id,
                filename=names[p.doc_id],
                char_start=p.char_start,
                char_end=p.char_end,
            )
            for p in passages
        ],
        texts=[p.text for p in passages],
    )
    return spans, context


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


def pct(x: float) -> str:
    return f"{x * 100:.0f}%"


async def main(with_answers: bool) -> None:
    s = get_settings()
    inner = embeddings.get_embedder()
    if inner is None:
        raise SystemExit("eval needs an embedding key (see .env.example)")
    embedder = CachedEmbedder(inner, f"{s.embedding_model}:{s.embedding_dimensions}")
    # 索引流水线 (indexing.py) 也走这个缓存: 它调用的是 embeddings.get_embedder()
    embeddings.get_embedder = lambda: embedder  # type: ignore[assignment]

    corpus = load_corpus()
    questions = load_questions(corpus)
    await database.connect(s.mongo_url, s.db_name)
    db = database.get_db()
    started = time.monotonic()
    kb_id = await build_index(db, corpus)
    chunks = await db[chunk_repo.CHILDREN].count_documents({})

    answerable = [q for q in questions if q.gold]
    ranks: list[int | None] = []
    top_answerable: list[float] = []
    top_none: list[float] = []
    ctx_hits = {(k, b): 0 for k in TOP_KS for b in BUDGETS}
    misses: list[str] = []
    ctx_misses: list[str] = []
    gen = {"answered": 0, "cited": 0, "correct": 0, "refused": 0}
    gen_rows: list[str] = []
    answers: list[dict[str, str]] = []  # 模型的原始回答, 写到 .cache/answers.json, 排查用

    for q in questions:
        hits, parents, names = await search(db, kb_id, embedder, q.question)
        top = hits[0].score if hits else 0.0
        if q.gold is None:
            top_none.append(top)
        else:
            top_answerable.append(top)
            rank = metrics.first_hit_rank(ranked_spans(hits, parents, names), q.gold)
            ranks.append(rank)
            if rank is None or rank > 3:
                misses.append(
                    f"- `{q.id}`（{q.question}）：答案排第 {rank or '20 名以外'}，最高分 {top:.3f}"
                )
            for k in TOP_KS:
                for b in BUDGETS:
                    spans, _ = context_for(
                        hits, parents, names, top_k=k, min_score=s.retrieval_min_score, budget=b
                    )
                    ctx_hits[(k, b)] += any(metrics.covers(sp, q.gold) for sp in spans)
            spans, _ = context_for(
                hits,
                parents,
                names,
                top_k=s.retrieval_top_k,
                min_score=s.retrieval_min_score,
                budget=s.context_max_tokens,
            )
            if not any(metrics.covers(sp, q.gold) for sp in spans):
                gold_score = next(
                    (h.score for h in hits if metrics.covers(hit_span(h, parents, names), q.gold)),
                    None,
                )
                why = (
                    "检索前 20 名里没有"
                    if gold_score is None
                    else f"答案所在子块的分数 {gold_score:.3f}"
                )
                ctx_misses.append(f"- `{q.id}`（{q.question}）：{why}")

        if with_answers:
            spans, context = context_for(
                hits,
                parents,
                names,
                top_k=s.retrieval_top_k,
                min_score=s.retrieval_min_score,
                budget=s.context_max_tokens,
            )
            text = await answer(context, q.question)
            cited = bool(metrics.cited_numbers(text))
            answers.append({"id": q.id, "question": q.question, "answer": text})
            if q.gold is None:
                refused = metrics.is_refusal(text)
                gen["refused"] += refused
                gen_rows.append(f"- `{q.id}`：{'拒答 ✓' if refused else '当成有答案回答了 ✗'}")
            else:
                ok = metrics.citation_correct(text, spans, q.gold)
                gen["answered"] += 1
                gen["cited"] += cited
                gen["correct"] += ok
                gen_rows.append(
                    f"- `{q.id}`："
                    + ("引用正确 ✓" if ok else "有引用但没指到答案 ✗" if cited else "没有引用 ✗")
                )
            await asyncio.sleep(4)  # 免费层每分钟的请求数有限, 别连着打

    await database.disconnect()

    best_t = metrics.best_threshold(top_answerable, top_none, THRESHOLDS)
    summary = {
        "questions": len(questions),
        "answerable": len(answerable),
        "chunks": chunks,
        "recall": {f"@{k}": round(metrics.recall_at(ranks, k), 3) for k in RECALL_KS},
        "mrr": round(metrics.mrr(ranks), 3),
        "threshold": {
            "current": s.retrieval_min_score,
            "current_accuracy": round(
                metrics.threshold_accuracy(top_answerable, top_none, s.retrieval_min_score), 3
            ),
            "best": best_t,
            "best_accuracy": round(metrics.threshold_accuracy(top_answerable, top_none, best_t), 3),
        },
        "context_recall": {
            f"top{k}/{b}": round(ctx_hits[(k, b)] / len(answerable), 3)
            for k in TOP_KS
            for b in BUDGETS
        },
    }
    if with_answers:
        summary["answers"] = {
            "citation_rate": round(gen["cited"] / gen["answered"], 3),
            "citation_accuracy": round(gen["correct"] / gen["answered"], 3),
            "refusal_rate": round(gen["refused"] / len(top_none), 3),
        }

    lines = [
        "# RAG 评测报告",
        "",
        f"- 语料：{len(corpus)} 篇文档，{chunks} 个子块；"
        f"问题：{len(questions)} 个（有答案 {len(answerable)}，没答案 {len(top_none)}）",
        f"- 配置：embedding `{s.embedding_model}`，top_k={s.retrieval_top_k}，"
        f"阈值 {s.retrieval_min_score}，"
        f"上下文预算 {s.context_max_tokens} token",
        f"- 用时 {time.monotonic() - started:.0f}s",
        "",
        "## 检索：找到了没有",
        "",
        *[f"- Recall@{k}：{pct(metrics.recall_at(ranks, k))}" for k in RECALL_KS],
        f"- MRR：{metrics.mrr(ranks):.3f}",
        "",
        "答案排在第 3 名以后的问题：",
        "",
        *(misses or ["- 没有"]),
        "",
        "## 拒答：阈值定在哪",
        "",
        f"- 有答案的问题，最高分：{min(top_answerable):.3f} – {max(top_answerable):.3f}",
        f"- 没答案的问题，最高分：{min(top_none):.3f} – {max(top_none):.3f}",
        *[
            f"- 阈值 {t:.2f}："
            f"判断准确率 {pct(metrics.threshold_accuracy(top_answerable, top_none, t))}"
            + ("（现在）" if abs(t - s.retrieval_min_score) < 1e-9 else "")
            + ("（最好）" if t == best_t else "")
            for t in THRESHOLDS
        ],
        "",
        "## 上下文：答案进没进送给模型的段落（阈值用现在的设置）",
        "",
        *[
            f"- top_k={k}："
            + "，".join(f"预算 {b} → {pct(ctx_hits[(k, b)] / len(answerable))}" for b in BUDGETS)
            for k in TOP_KS
        ],
        "",
        "用现在的设置，答案没进上下文的问题：",
        "",
        *(ctx_misses or ["- 没有"]),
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
        CACHE.parent.mkdir(exist_ok=True)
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
