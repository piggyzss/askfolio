"""评测的公共部分: 建索引, 缓存外部调用, 用**线上同一套函数**跑一个检索方案, 逐题记录结果.

run.py (评现在的配置) 和 matrix.py (对比多种切分 × 检索方案) 都用它.

线上的检索是 documents/services/retrieval.py:
    候选 (向量 + 关键词) → first_stage (门槛, 融合) → rerank → to_hits → compose
这里调的是同样的函数, 只是参数由评测传进来 (Variant), 不读配置. 评测和线上走两套逻辑的话,
测出来的就不是线上的效果.
"""

import asyncio
import hashlib
import json
import time
from collections.abc import Sequence
from dataclasses import dataclass, field
from datetime import timedelta

from app.core import db as database
from app.core.config import get_settings
from app.core.errors import LLMUnavailableError
from app.llm.embeddings import Embedder, Vector
from app.llm.rerank import Reranker
from app.modules.documents.index.repositories import chunks as chunk_repo
from app.modules.documents.jobs import worker
from app.modules.documents.repositories import documents as doc_repo
from app.modules.documents.services import documents as doc_service
from app.modules.documents.services.retrieval import Context, rerank, to_context
from app.modules.knowledge_bases import service as kb_service
from app.modules.knowledge_bases.schemas import KnowledgeBaseCreate
from app.rag.composer import ParentKey, compose
from app.rag.keyword import identifiers
from app.rag.ranking import Candidate, Mode, Scope, first_stage, to_hits
from app.rag.types import Chunk

from eval import metrics
from eval.dataset import ROOT, Question
from eval.metrics import Span

OWNER = "eval:owner"
# 每一路取前多少个候选: 和线上的 retrieval_candidates 一样. 检索指标也看这么多名
SEARCH_LIMIT = 20
CACHE_DIR = ROOT / ".cache"


# --------------------------缓存: 同样的输入, 外部模型只调一次--------------------------


def _hash(*parts: str) -> str:
    return hashlib.sha256("\x00".join(parts).encode()).hexdigest()


class CachedEmbedder:
    """在真实的 embedder 外面包一层文件缓存: 同一个模型, 同一段文字, 只算一次.

    评测每次都重建索引, 不缓存的话每跑一次都要把几百个子块重新算一遍
    (免费层每分钟 100 段, 要好几分钟). 换切分参数时, 没变的块照样命中缓存.
    """

    FILE = CACHE_DIR / "embeddings.json"

    def __init__(self, inner: Embedder, key: str) -> None:
        self._inner = inner
        self._key = key  # 模型名 + 维数: 换了模型, 旧的向量自然对不上, 不会被误用
        self._cache: dict[str, Vector] = (
            json.loads(self.FILE.read_text()) if self.FILE.exists() else {}
        )

    def _hash(self, text: str) -> str:
        # 和 Day 7 的缓存键一样 (模型 + 换行 + 文字), 旧缓存照样能用
        return hashlib.sha256(f"{self._key}\n{text}".encode()).hexdigest()

    async def embed(self, texts: Sequence[str], *, patient: bool = False) -> list[Vector]:
        keys = [self._hash(t) for t in texts]
        missing = [t for t, k in zip(texts, keys, strict=True) if k not in self._cache]
        if missing:
            # 评测不着急: 被限流就等 (patient), 不要中途失败
            vectors = await self._inner.embed(missing, patient=True)
            for t, v in zip(missing, vectors, strict=True):
                self._cache[self._hash(t)] = v
            CACHE_DIR.mkdir(exist_ok=True)
            self.FILE.write_text(json.dumps(self._cache))
        return [self._cache[k] for k in keys]


class CachedReranker:
    """重排的文件缓存, 顺带记下每次真实调用花了多久 (毫秒).

    同一个重排模型, 同一个问题, 同一组候选 → 只调一次. 被限流时等一会儿再试:
    评测里不能让重排悄悄失败 (线上失败会退回原顺序, 评测要是也这样, 测出来的就不是重排的效果).
    """

    FILE = CACHE_DIR / "rerank.json"

    def __init__(self, inner: Reranker, *, pause: float) -> None:
        self._inner = inner
        self._pause = pause  # 每次真实调用之后歇一会儿, 免得撞上每分钟的请求数上限
        self._cache: dict[str, dict[str, object]] = (
            json.loads(self.FILE.read_text()) if self.FILE.exists() else {}
        )
        self.last_ms = 0.0

    @property
    def name(self) -> str:
        return self._inner.name

    async def rerank(self, query: str, documents: Sequence[str]) -> list[float]:
        key = _hash(self.name, query, *documents)
        if key not in self._cache:
            for attempt in range(5):
                started = time.monotonic()
                try:
                    scores = await self._inner.rerank(query, documents)
                    break
                except LLMUnavailableError:
                    if attempt == 4:
                        raise
                    await asyncio.sleep(15 * (attempt + 1))
            ms = (time.monotonic() - started) * 1000
            self._cache[key] = {"scores": scores, "ms": ms}
            CACHE_DIR.mkdir(exist_ok=True)
            self.FILE.write_text(json.dumps(self._cache))
            await asyncio.sleep(self._pause)
        entry = self._cache[key]
        self.last_ms = float(entry["ms"])  # type: ignore[arg-type]
        return [float(s) for s in entry["scores"]]  # type: ignore[attr-defined]


# --------------------------建索引--------------------------


async def build_index(db: database.Database, corpus: dict[str, str]) -> str:
    """清空评测库, 建一个知识库, 把 corpus 传上去, 让 worker 处理完. 返回知识库 id.

    切分参数和上下文标签读的是 get_settings(): 调用前改好它, 就是用那组参数索引.
    """
    for name in await db.list_collection_names():
        await db.drop_collection(name)
    from app.indexes import ensure_all_indexes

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


# --------------------------一个问题的候选 (所有方案共用)--------------------------


@dataclass(frozen=True)
class Retrieved:
    """一个问题的两路候选和要用到的父块, 文件名. 同一个索引上, 各个方案共用这一份."""

    vector: list[Candidate]
    keyword: list[Candidate]
    parents: dict[ParentKey, Chunk]
    names: dict[str, str]
    exact: bool  # 问题里的标识符在知识库里原样出现 (门槛的 "标识符放行" 看它)

    @property
    def top_score(self) -> float:
        return self.vector[0].score if self.vector else 0.0


async def retrieve(db: database.Database, kb_id: str, embedder: Embedder, q: str) -> Retrieved:
    [query] = await embedder.embed([q])
    vector = await chunk_repo.search_local(db, OWNER, kb_id, query, limit=SEARCH_LIMIT)
    keyword = await chunk_repo.search_keyword(db, OWNER, kb_id, q, limit=SEARCH_LIMIT)
    every = [*vector, *keyword]
    parents = await chunk_repo.get_parents(db, ((c.doc_id, c.parent_seq) for c in every))
    names = await doc_repo.filenames(db, list({c.doc_id for c in every}))
    ids = identifiers(q)
    exact = bool(ids) and await chunk_repo.mentions_any(db, OWNER, kb_id, ids)
    return Retrieved(vector, keyword, parents, names, exact)


# --------------------------一个检索方案--------------------------


@dataclass(frozen=True)
class Variant:
    """一种检索方案. 名字出现在报告里."""

    name: str
    mode: Mode = "vector"
    scope: Scope = "chunk"
    rerank: bool = False
    exact: bool = False  # 门槛的标识符放行


@dataclass
class Outcome:
    """一个问题在一个方案下的结果."""

    question: Question
    top_score: float  # 向量最高分 (门槛看的就是它)
    refused: bool  # 门槛没过: 什么都不送给模型
    rank: int | None  # 有答案的题: 答案所在的父块在最终排名里排第几 (门槛之后); 没找到 None
    in_context: bool  # 有答案的题: 答案进没进送给模型的段落
    spans: list[Span]  # 送给模型的段落区间 (第 i 个是 [i+1])
    context: Context
    rerank_ms: float | None = None


def _parent_spans(ranked: Sequence[Candidate], r: Retrieved) -> list[Span]:
    """候选按名次换成父块区间 (同一个父块只算一次, 排在它第一次出现的位置)."""
    seen: set[ParentKey] = set()
    out: list[Span] = []
    for c in ranked:
        key = (c.doc_id, c.parent_seq)
        if key in seen or key not in r.parents:
            continue
        seen.add(key)
        p = r.parents[key]
        out.append(Span(r.names[c.doc_id], p.char_start, p.char_end))
    return out


async def run_variant(
    q: Question,
    r: Retrieved,
    v: Variant,
    *,
    min_score: float,
    top_k: int,
    budget: int,
    reranker: CachedReranker | None,
) -> Outcome:
    ranked = first_stage(
        r.vector,
        r.keyword,
        mode=v.mode,
        scope=v.scope,
        min_score=min_score,
        exact_match=v.exact and r.exact,
    )
    rerank_ms = None
    if v.rerank and reranker is not None and ranked:
        ranked = await rerank(reranker, q.question, ranked)
        rerank_ms = reranker.last_ms
    passages = compose(to_hits(ranked, top_k=top_k), r.parents, max_tokens=budget)
    context = to_context(passages, r.names)
    spans = [Span(src.filename, src.char_start, src.char_end) for src in context.sources]
    rank, in_context = None, False
    if q.gold is not None:
        gold = q.gold
        rank = metrics.first_hit_rank(_parent_spans(ranked, r), gold)
        in_context = any(metrics.covers(s, gold) for s in spans)
    return Outcome(
        question=q,
        top_score=r.top_score,
        refused=not ranked,
        rank=rank,
        in_context=in_context,
        spans=spans,
        context=context,
        rerank_ms=rerank_ms,
    )


# --------------------------汇总--------------------------

RECALL_KS = (1, 3, 5)


@dataclass
class Summary:
    """一组题 (原题 / 难题 / 全部) 在一个方案下的指标."""

    questions: int
    recall: dict[int, float] = field(default_factory=dict)
    mrr: float = 0.0
    context: float = 0.0  # 答案进上下文的比例
    gate: float = 0.0  # 门槛判断 "该不该答" 的准确率
    rerank_ms: float | None = None  # 重排平均耗时

    def as_dict(self) -> dict[str, object]:
        return {
            "questions": self.questions,
            "recall": {f"@{k}": round(v, 3) for k, v in self.recall.items()},
            "mrr": round(self.mrr, 3),
            "context": round(self.context, 3),
            "gate": round(self.gate, 3),
            **({"rerank_ms": round(self.rerank_ms)} if self.rerank_ms is not None else {}),
        }


def summarize(outcomes: Sequence[Outcome]) -> Summary:
    answerable = [o for o in outcomes if o.question.gold]
    ranks = [o.rank for o in answerable]
    right = sum(1 for o in outcomes if o.refused == (o.question.gold is None))
    timed = [o.rerank_ms for o in outcomes if o.rerank_ms is not None]
    return Summary(
        questions=len(outcomes),
        recall={k: metrics.recall_at(ranks, k) for k in RECALL_KS} if ranks else {},
        mrr=metrics.mrr(ranks) if ranks else 0.0,
        context=sum(o.in_context for o in answerable) / len(answerable) if answerable else 0.0,
        gate=right / len(outcomes),
        rerank_ms=sum(timed) / len(timed) if timed else None,
    )


def by_set(outcomes: Sequence[Outcome]) -> dict[str, Summary]:
    """原题 (Day 7 的 33 题), 难题 (Day 8 补的), 全部."""
    return {
        "原题": summarize([o for o in outcomes if not o.question.hard]),
        "难题": summarize([o for o in outcomes if o.question.hard]),
        "全部": summarize(outcomes),
    }


def pct(x: float) -> str:
    return f"{x * 100:.0f}%"
