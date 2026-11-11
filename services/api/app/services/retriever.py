"""Retriever: 问题 → 送进 prompt 的上下文段落 (带引用编号和文件名).

    问题 ──embed──▶ 问题向量 ──向量检索──▶ 最相近的子块 (Hit, 带相似度)
         ──过滤掉相似度太低的──▶ 取它们的父块 ──compose──▶ 段落 [1] [2]... + 文件名

向量检索在哪做由配置决定 (config.vector_search): 本地在 Python 里算, 线上交给 Atlas.
两种都只搜 "这个知识库 + 这个主人" 的块 - 权限过滤在检索的同一次查询里, 不是召回之后再筛.

相似度阈值 (retrieval_min_score) 是 "拒答" 的第一道关: 和问题关系太远的块不送给模型,
一个都没有时上下文就是空的, 系统提示词会让模型直接说 "文档里没找到", 而不是编一个答案.
"""

from dataclasses import dataclass

from app.config import get_settings
from app.db import Database
from app.llm import embeddings
from app.models import AnswerSource
from app.rag.composer import compose
from app.repositories import chunks as chunk_repo
from app.repositories import documents as doc_repo


@dataclass(frozen=True)
class Context:
    """检索的结果. sources 和 texts 一一对应: 第 i 段的出处和文字."""

    sources: list[AnswerSource]
    texts: list[str]


EMPTY = Context(sources=[], texts=[])


async def retrieve(db: Database, owner_id: str, kb_id: str, question: str) -> Context:
    embedder = embeddings.get_embedder()
    if embedder is None:
        return EMPTY
    s = get_settings()
    [query] = await embedder.embed([question])
    search = chunk_repo.search_atlas if s.vector_search == "atlas" else chunk_repo.search_local
    hits = [
        h
        for h in await search(db, owner_id, kb_id, query, limit=s.retrieval_top_k)
        if h.score >= s.retrieval_min_score
    ]
    parents = await chunk_repo.get_parents(db, ((h.doc_id, h.parent_seq) for h in hits))
    passages = compose(hits, parents, max_tokens=s.context_max_tokens)

    # 检索到组装之间文档可能刚被删掉: 文件名取不到的段落不要
    names = await doc_repo.filenames(db, list({p.doc_id for p in passages}))
    kept = [p for p in passages if p.doc_id in names]
    # 去掉段落后编号要连续: 回答里的 [n] 必须能对上
    return Context(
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
        texts=[p.text for p in kept],
    )
