"""Retriever: 问题 → 送进 prompt 的上下文段落 (带引用编号和文件名).

    问题 ──embed──▶ 问题向量 ──向量检索──▶ 向量候选 ─┐
         ──BM25 (hybrid 时)──────────────▶ 关键词候选 ┴─ 门槛 ─ 融合 ─ 重排 ─ 前 top_k 个
         ──取它们的父块──compose──▶ 段落 [1] [2]... + 文件名

每一步怎么排在 rag/ranking.py (纯函数); 这里负责取数据, 调重排模型, 按配置串起来.
向量检索在哪做由配置决定 (config.vector_search): 本地在 Python 里算, 线上交给 Atlas.
两种都只搜 "这个知识库 + 这个主人" 的块 - 权限过滤在检索的同一次查询里, 不是召回之后再筛.

相似度阈值 (retrieval_min_score) 是 "拒答" 的第一道关: 和问题关系太远的块不送给模型,
一个都没有时上下文就是空的, 系统提示词会让模型直接说 "文档里没找到", 而不是编一个答案.

每一项的选择 (混合检索, 重排, 阈值怎么用) 都由评测数据决定, 见 eval/matrix.md.

两层缓存 (共享状态 app/core/kv, 多个实例共用; 缓存出错就当没命中):

  问题的向量    键: 向量模型 + 维数 + 问题文字的哈希      同样的字永远是同样的向量, 只靠过期时间清掉
  检索结果      键: 主人 + 知识库 + 内容版本号 + 检索配置 + 问题的哈希
                内容版本号 (index/repositories/versions.py): 文档加了、删了、重新处理了就变, 旧结果自然用不上
                检索配置: 调参数 (top_k、阈值、混合检索、重排) 以后旧结果也不能再用

最常见的命中: 建议问题 (入库时已经用同一个问题检索验证过一次)、反复问同一个问题、
同一个知识库里不同的人问一样的公开问题. 回答本身不缓存: 每个人的记忆、偏好、对话不一样.
"""

import hashlib
import json
import struct
from collections.abc import Sequence
from dataclasses import dataclass

from app.core import kv
from app.core.config import Settings, get_settings
from app.core.db import Database
from app.core.errors import LLMError
from app.core.logs import LogEvent, log_event
from app.llm import embeddings
from app.llm.rerank import Reranker, get_reranker
from app.modules.documents.index.repositories import chunks as chunk_repo
from app.modules.documents.index.repositories import versions
from app.modules.documents.repositories import documents as doc_repo
from app.modules.documents.schemas import AnswerSource
from app.rag.composer import Passage, compose
from app.rag.keyword import identifiers
from app.rag.ranking import Candidate, first_stage, reorder, to_hits


@dataclass(frozen=True)
class Context:
    """检索的结果. sources 和 texts 一一对应: 第 i 段的出处和文字."""

    sources: list[AnswerSource]
    texts: list[str]


EMPTY = Context(sources=[], texts=[])


def to_context(passages: Sequence[Passage], names: dict[str, str]) -> Context:
    """组装好的段落 + 文档 id → 文件名 → 送给模型的上下文 (评测也用它, 和线上同一份代码).

    文件名取不到的段落不要 (检索到组装之间文档可能刚被删掉); 去掉段落后编号重新排成连续的,
    回答里的 [n] 必须能对上.
    """
    kept = [p for p in passages if p.doc_id in names]
    return Context(
        # sources：编号、文件名、原文区间，前端用来把 [n] 变成可点的角标
        sources=[
            AnswerSource(
                n=i,
                doc_id=p.doc_id,
                filename=names[p.doc_id],
                char_start=p.char_start,
                char_end=p.char_end,
            )
            for i, p in enumerate(kept, start=1)
        ],
        # texts：段落正文
        texts=[p.text for p in kept],
    )


async def rerank(reranker: Reranker, question: str, ranked: list[Candidate]) -> list[Candidate]:
    """用重排模型重新排序.

    重排是锦上添花: 失败 (超时, 限流, 回复格式不对) 时用原来的顺序, 提问照常.
    """
    if not ranked:
        return ranked
    try:
        scores = await reranker.rerank(question, [c.text for c in ranked])
    except LLMError as e:
        log_event(LogEvent.RERANK_FAILED, error=str(e))
        return ranked
    return reorder(ranked, scores)


async def candidates(
    db: Database, owner_id: str, kb_id: str, question: str, query: Sequence[float]
) -> tuple[list[Candidate], list[Candidate]]:
    """两路候选: 向量 (按分数从高到低) 和关键词 (只用向量时是空的)."""
    s = get_settings()
    search = chunk_repo.search_atlas if s.vector_search == "atlas" else chunk_repo.search_local
    vector = await search(db, owner_id, kb_id, list(query), limit=s.retrieval_candidates)
    keyword = (
        await chunk_repo.search_keyword(db, owner_id, kb_id, question, limit=s.retrieval_candidates)
        if s.retrieval_mode == "hybrid"
        else []
    )
    return vector, keyword


QUERY_VECTOR_TTL = 7 * 24 * 3600  # 问题的向量: 一周没人再问就清掉 (只是省空间, 本身不会过期)
CONTEXT_TTL = 6 * 3600  # 检索结果: 版本号已经保证了正确, 过期时间只是不让冷门问题一直占着


def _digest(text: str) -> str:
    return hashlib.sha256(text.encode()).hexdigest()[:32]


def _config_tag(s: Settings) -> str:
    """影响检索结果的配置 → 一个短哈希. 任何一项变了, 缓存键就变."""
    parts = (
        s.embedding_model, s.embedding_dimensions, s.vector_search, s.retrieval_mode,
        s.retrieval_candidates, s.retrieval_top_k, s.retrieval_min_score, s.retrieval_min_score_scope,
        s.retrieval_exact_match, s.rerank_provider, s.rerank_model, s.context_max_tokens,
    )
    return _digest(repr(parts))[:12]


async def embed_query(embedder: embeddings.Embedder, question: str) -> list[float]:
    """问题的向量, 先查缓存. 存成 float32 的二进制 (768 维 = 3KB; 存成 JSON 文字要 15KB 左右)."""
    s = get_settings()
    key = f"qvec:{s.embedding_model}:{s.embedding_dimensions}:{_digest(question)}"
    hit = await kv.cached_get(key)
    if hit and len(hit) % 4 == 0:
        return list(struct.unpack(f"<{len(hit) // 4}f", hit))
    [query] = await embedder.embed([question])
    await kv.cached_set(key, struct.pack(f"<{len(query)}f", *query), QUERY_VECTOR_TTL)
    return query


def _dump(context: Context) -> bytes:
    return json.dumps(
        {"sources": [x.model_dump() for x in context.sources], "texts": context.texts}
    ).encode()


def _load(raw: bytes) -> Context | None:
    try:
        data = json.loads(raw)
        return Context(
            sources=[AnswerSource(**x) for x in data["sources"]], texts=list(data["texts"])
        )
    except (ValueError, KeyError, TypeError):
        return None  # 格式变了的旧缓存: 当没命中


async def retrieve(db: Database, owner_id: str, kb_id: str, question: str) -> Context:
    embedder = embeddings.get_embedder()
    if embedder is None:
        return EMPTY
    s = get_settings()
    version = await versions.get(db, kb_id)
    key = f"ctx:{owner_id}:{kb_id}:{version}:{_config_tag(s)}:{_digest(question)}"
    hit = await kv.cached_get(key)
    if hit is not None and (cached := _load(hit)) is not None:
        return cached
    context = await _retrieve(db, embedder, owner_id, kb_id, question)
    await kv.cached_set(key, _dump(context), CONTEXT_TTL)
    return context


async def _retrieve(
    db: Database, embedder: embeddings.Embedder, owner_id: str, kb_id: str, question: str
) -> Context:
    s = get_settings()
    # 问题转成向量
    query = await embed_query(embedder, question)
    vector, keyword = await candidates(db, owner_id, kb_id, question, query)
    exact = False
    if s.retrieval_exact_match:
        ids = identifiers(question)
        exact = bool(ids) and await chunk_repo.mentions_any(db, owner_id, kb_id, ids)
    ranked = first_stage(
        vector,
        keyword,
        mode=s.retrieval_mode,
        scope=s.retrieval_min_score_scope,
        min_score=s.retrieval_min_score,
        exact_match=exact,
    )
    reranker = get_reranker()
    if reranker is not None:
        ranked = await rerank(reranker, question, ranked)
    hits = to_hits(ranked, top_k=s.retrieval_top_k)
    parents = await chunk_repo.get_parents(db, ((h.doc_id, h.parent_seq) for h in hits))
    passages = compose(hits, parents, max_tokens=s.context_max_tokens)

    names = await doc_repo.filenames(db, list({p.doc_id for p in passages}))
    return to_context(passages, names)
