"""Day 8 的对比矩阵: 几种切分 × 几种检索方案, 同一套题, 同一套指标.

结果写到 eval/matrix.md / matrix.json.

运行 (在 services/api 下):
    uv run python -m eval.matrix                    重排只比 LLM 打分 (用平台的 LLM key)
    uv run python -m eval.matrix --rerank llm jina  再加专用的 rerank 接口
                                                    (要 ASKFOLIO_RERANK_API_KEY)

怎么读:
  - 每种切分要重新索引一遍 (向量有缓存, 没变的块不重算)
  - 检索方案在同一个索引上比: 候选是同一份, 只换 "门槛 / 融合 / 重排"
  - 重排要调外部模型, 只在两种切分上跑 (现在的, 和带上下文标签的); 结果缓存在 .cache/rerank.json
  - 原题 (Day 7 的 33 题) 和难题 (Day 8 补的) 分开看: 原题已经接近满分, 改进主要看难题

指标的意思见 run.py; 这里的 Recall 和 MRR 按门槛之后的最终排名算.
"""

import argparse
import asyncio
import json
import os
import time
from dataclasses import dataclass

# 必须在读配置之前: 评测用单独的库, 不碰开发库里的数据
os.environ["ASKFOLIO_DB_NAME"] = "askfolio_eval"

from app import db as database  # noqa: E402
from app.config import get_settings  # noqa: E402
from app.repositories import chunks as chunk_repo  # noqa: E402

from eval.dataset import ROOT, load_corpus, load_questions  # noqa: E402
from eval.pipeline import (  # noqa: E402
    CachedReranker,
    Outcome,
    Summary,
    Variant,
    build_index,
    by_set,
    pct,
    retrieve,
    run_variant,
)
from eval.run import cached_reranker, install_cached_embedder  # noqa: E402

MATRIX_MD = ROOT / "matrix.md"
MATRIX_JSON = ROOT / "matrix.json"


@dataclass(frozen=True)
class Chunking:
    name: str
    parent: int
    child: int
    headers: bool = False
    rerank: bool = False  # 这种切分上也跑重排 (重排要调外部模型, 不是每种都跑)


CHUNKINGS = [
    Chunking("父 2000 / 子 400（现在）", 2000, 400, rerank=True),
    Chunking("父 2000 / 子 200", 2000, 200),
    Chunking("父 2000 / 子 600", 2000, 600),
    Chunking("父 1000 / 子 400", 1000, 400),
    Chunking("父 2000 / 子 400 + 上下文标签", 2000, 400, headers=True, rerank=True),
]

BASE_VARIANTS = [
    Variant("向量 · 阈值按子块（Day 7）", "vector", "chunk"),
    Variant("向量 · 阈值按子块 + 标识符放行（Day 8 默认）", "vector", "chunk", exact=True),
    Variant("向量 · 阈值按问题", "vector", "question"),
    Variant("混合 · 阈值按问题", "hybrid", "question"),
]


def rerank_variants(provider: str) -> list[Variant]:
    # 重排要配 "按问题判断" (被逐块筛掉的块没机会被重排排上来), 也带上标识符放行
    return [
        Variant(f"向量 + 重排 {provider}", "vector", "question", rerank=True, exact=True),
        Variant(f"混合 + 重排 {provider}", "hybrid", "question", rerank=True, exact=True),
    ]


def line(variant: str, sets: dict[str, Summary]) -> str:
    def part(label: str) -> str:
        sm = sets[label]
        return (
            f"{label} R@1 {pct(sm.recall[1])} · R@3 {pct(sm.recall[3])} · MRR {sm.mrr:.2f} · "
            f"上下文 {pct(sm.context)}"
        )

    ms = sets["全部"].rerank_ms
    return (
        f"- **{variant}**：{part('原题')} ｜ {part('难题')} ｜ 该不该答 {pct(sets['全部'].gate)}"
        + (f" ｜ 重排 {ms:.0f}ms" if ms is not None else "")
    )


async def main(providers: list[str]) -> None:
    s = get_settings()
    embedder = install_cached_embedder()
    rerankers: dict[str, CachedReranker] = {}
    for p in providers:
        cached = cached_reranker(p)
        if cached is None:
            raise SystemExit(f"rerank {p}: no key / LLM configured")
        rerankers[p] = cached

    corpus = load_corpus()
    questions = load_questions(corpus)
    await database.connect(s.mongo_url, s.db_name)
    db = database.get_db()
    started = time.monotonic()
    results: dict[str, dict[str, object]] = {}
    lines = [
        "# Day 8 对比矩阵：切分 × 检索方案",
        "",
        f"- 问题：{len(questions)} 个（原题 {sum(not q.hard for q in questions)}，"
        f"难题 {sum(q.hard for q in questions)}）；"
        f"top_k={s.retrieval_top_k}，阈值 {s.retrieval_min_score}，预算 {s.context_max_tokens}",
        "- 每行：原题 ｜ 难题 ｜ 该不该答（门槛判断对的比例，全部题）｜ 重排平均耗时",
        "- R@k：答案在前 k 名里的比例；MRR：答案排名的倒数的平均；上下文：答案进了送给模型的段落",
    ]

    for ch in CHUNKINGS:
        s.chunk_parent_max_tokens, s.chunk_child_max_tokens = ch.parent, ch.child
        s.chunk_context_headers = ch.headers
        kb_id = await build_index(db, corpus)
        chunks = await db[chunk_repo.CHILDREN].count_documents({})
        variants = list(BASE_VARIANTS)
        if ch.rerank:
            for p in providers:
                variants += rerank_variants(p)
        outcomes: dict[str, list[Outcome]] = {v.name: [] for v in variants}
        for q in questions:
            r = await retrieve(db, kb_id, embedder, q.question)
            for v in variants:
                reranker = rerankers.get(v.name.rsplit(" ", 1)[-1]) if v.rerank else None
                outcomes[v.name].append(
                    await run_variant(
                        q,
                        r,
                        v,
                        min_score=s.retrieval_min_score,
                        top_k=s.retrieval_top_k,
                        budget=s.context_max_tokens,
                        reranker=reranker,
                    )
                )
        lines += ["", f"## {ch.name}（{chunks} 个子块）", ""]
        results[ch.name] = {"chunks": chunks}
        for v in variants:
            sets = by_set(outcomes[v.name])
            lines.append(line(v.name, sets))
            results[ch.name][v.name] = {label: sm.as_dict() for label, sm in sets.items()}
        print(f"done: {ch.name} ({time.monotonic() - started:.0f}s)")

    await database.disconnect()
    lines += ["", f"用时 {time.monotonic() - started:.0f}s"]
    MATRIX_MD.write_text("\n".join(lines) + "\n")
    MATRIX_JSON.write_text(json.dumps(results, ensure_ascii=False, indent=2) + "\n")
    print("\n".join(lines))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Day 8 chunking x retrieval matrix")
    parser.add_argument(
        "--rerank", nargs="*", default=["llm"], help="rerank providers to compare (llm, jina, ...)"
    )
    asyncio.run(main(parser.parse_args().rerank))
