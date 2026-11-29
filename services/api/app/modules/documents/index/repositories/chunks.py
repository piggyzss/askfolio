"""切块的数据访问层: parent_chunks 和 child_chunks 两个集合.

  parent_chunks   doc_id, kb_id, owner_id, seq, char_start, char_end, text, tokens
  child_chunks    同上 + parent_seq + embedding (归一化的向量; 向量索引只建在这里)

建模决策一: 子块用 (doc_id, parent_seq) 指向父块, 而不是父块的 _id

  (doc_id, seq) 是块的**自然键**: 同一篇文档用同一套参数切, 第几块永远是第几块.
  用它做定位, 写入时就不需要 "先插父块, 拿到 _id, 再插子块", 两个集合可以各自一次批量写完;
  重复执行时也能精确地覆盖上一次的结果 (见 replace_for_document).

建模决策二: kb_id / owner_id 冗余到每一个块上

  Day 6 检索时要在**同一次向量查询里**只搜这个知识库, 不能先召回再过滤
  (先召回 top-k 再过滤掉别的知识库, 剩下的就不到 k 个了). 见 architecture.md.

建模决策三: 块是**派生数据**, 删除时硬删, 不走软删除

  软删除是为了在保留期内能找回用户的数据. 块不是用户的数据, 是从原始文件算出来的:
  原始文件还在 (软删除保留着), 块随时能重新切出来. 所以文档一删, 块直接删掉,
  也不需要 deleted 字段 - 这两个集合的查询不用记得带 ALIVE.
"""

import re
from collections.abc import Iterable, Sequence
from typing import Any

from pymongo import ReplaceOne, UpdateOne
from pymongo.errors import OperationFailure

from app.core.config import get_settings
from app.core.db import Database, MongoDoc
from app.llm.embeddings import Vector
from app.modules.documents.index.repositories import versions
from app.modules.documents.schemas import ChunkSpan, Document, ParentChunkSpan
from app.rag.composer import ParentKey
from app.rag.keyword import bm25_scores
from app.rag.ranking import Candidate
from app.rag.types import Chunk, ParentChunk

PARENTS = "parent_chunks"
CHILDREN = "child_chunks"


def _fields(chunk: Chunk) -> MongoDoc:
    return {
        "seq": chunk.seq,
        "char_start": chunk.char_start,
        "char_end": chunk.char_end,
        "text": chunk.text,
        "tokens": chunk.tokens,
    }


async def replace_for_document(
    db: Database, document: Document, parents: Sequence[ParentChunk]
) -> None:
    """写入一篇文档的全部块, 覆盖上一次的结果.

    索引任务可能被执行不止一次 (至少一次投递), 甚至两次执行**同时在跑**:
    worker A 卡住, 租约过期, worker B 接手, A 又醒了过来. 围栏能挡住 A 改任务状态,
    挡不住 A 的 handler 已经在写块. 所以这里的写法必须经得起 "两份同时写":

      先删后插   A 删, B 删, A 插, B 插 → 每个块都有两份
      按键覆盖   每个块按 (doc_id, seq) upsert, 谁后写谁的为准; 两份内容本来就一样 → 结果只有一份

    覆盖完再删掉序号超出本次块数的旧块 (上次切出来的块更多时会有).
    先写父块再写子块: 检索命中子块时, 它指向的父块一定已经在了.
    """
    base: MongoDoc = {"doc_id": document.id, "kb_id": document.kb_id, "owner_id": document.owner_id}
    batches = {
        PARENTS: [{**base, **_fields(p)} for p in parents],
        CHILDREN: [
            {**base, "parent_seq": p.seq, **_fields(c)} for p in parents for c in p.children
        ],
    }
    for coll, docs in batches.items():
        if docs:
            await db[coll].bulk_write(
                [
                    ReplaceOne({"doc_id": d["doc_id"], "seq": d["seq"]}, d, upsert=True)
                    for d in docs
                ],
                ordered=False,
            )
        await db[coll].delete_many({"doc_id": document.id, "seq": {"$gte": len(docs)}})
    await versions.bump(db, [document.kb_id])  # 检索结果的缓存跟着作废 (versions.py)


async def set_embeddings(db: Database, doc_id: str, vectors: Sequence[Vector], model: str) -> None:
    """给一篇文档的子块写上向量: 第 i 个向量属于 seq = i 的子块 (索引任务按 seq 顺序算的).

    model: 算向量用的 embedding 模型, 和向量一起存 (2026-11-28 起). 不同模型的向量不能互相比,
    以后换模型 (或者模型被服务商下线) 时, 靠它找出哪些块还是旧模型算的、要重新算 (scripts/embedding_models.py).
    """
    if vectors:
        await db[CHILDREN].bulk_write(
            [
                UpdateOne({"doc_id": doc_id, "seq": seq}, {"$set": {"embedding": v, "embedding_model": model}})
                for seq, v in enumerate(vectors)
            ],
            ordered=False,
        )
        first = await db[CHILDREN].find_one({"doc_id": doc_id}, {"kb_id": 1})
        if first:
            await versions.bump(db, [first["kb_id"]])


async def count_by_embedding_model(db: Database) -> dict[str | None, int]:
    """有向量的子块按 embedding 模型数一数. None = 2026-11-28 以前算的, 没记模型."""
    pipeline: list[dict[str, Any]] = [
        {"$match": {"embedding": {"$exists": True}}},
        {"$group": {"_id": "$embedding_model", "n": {"$sum": 1}}},
    ]
    return {row["_id"]: row["n"] async for row in await db[CHILDREN].aggregate(pipeline)}


async def backfill_embedding_model(db: Database, model: str) -> int:
    """给没记模型的子块补上模型名 (确认它们都是这个模型算的才用). 返回补了几块."""
    result = await db[CHILDREN].update_many(
        {"embedding": {"$exists": True}, "embedding_model": {"$exists": False}},
        {"$set": {"embedding_model": model}},
    )
    return result.modified_count


def _dot(a: Sequence[float], b: Sequence[float]) -> float:
    return sum(x * y for x, y in zip(a, b, strict=False))


async def search_local(
    db: Database, owner_id: str, kb_id: str, query: Vector, *, limit: int
) -> list[Candidate]:
    """本地的向量检索: 把这个知识库的子块向量全读出来, 逐个算相似度, 取最高的 limit 个.

    本地的普通 MongoDB 没有向量检索. 几百上千个子块, 每个 768 个数, 在 Python 里算也就几十毫秒;
    知识库再大就该交给 Atlas (search_atlas). 向量都归一化过, 点积就是余弦相似度.
    权限过滤 (kb_id + owner_id) 在查询条件里, 别人的块根本不会被读出来.
    """
    cursor = db[CHILDREN].find(
        {"kb_id": kb_id, "owner_id": owner_id, "embedding": {"$exists": True}},
        {"_id": 0, "doc_id": 1, "seq": 1, "parent_seq": 1, "text": 1, "embedding": 1},
    )
    hits = [
        Candidate(c["doc_id"], c["seq"], c["parent_seq"], c["text"], _dot(query, c["embedding"]))
        async for c in cursor
    ]
    hits.sort(key=lambda h: h.score, reverse=True)
    return hits[:limit]


async def search_keyword(
    db: Database, owner_id: str, kb_id: str, question: str, *, limit: int
) -> list[Candidate]:
    """关键词检索 (BM25, 见 rag/keyword.py): 把这个知识库的子块文字读出来, 在 Python 里打分.

    本地和线上 (Atlas) 用的都是这一个实现, 两边结果一致. 和本地的向量检索一样,
    知识库在几千个子块以内没问题; 再大就该换成数据库自己的全文检索 (Atlas Search).
    一个词都没对上的块 (0 分) 不算候选. 只搜有向量的块: 和向量检索看到的是同一批块.
    """
    rows = await db[CHILDREN].find(
        {"kb_id": kb_id, "owner_id": owner_id, "embedding": {"$exists": True}},
        {"_id": 0, "doc_id": 1, "seq": 1, "parent_seq": 1, "text": 1},
    ).to_list(None)
    scores = bm25_scores(question, [r["text"] for r in rows])
    hits = [
        Candidate(r["doc_id"], r["seq"], r["parent_seq"], r["text"], score)
        for r, score in zip(rows, scores, strict=True)
        if score > 0
    ]
    hits.sort(key=lambda h: h.score, reverse=True)
    return hits[:limit]


async def mentions_any(db: Database, owner_id: str, kb_id: str, names: Sequence[str]) -> bool:
    """这个知识库里, 有没有子块原样包含其中某个标识符 (不区分大小写). 给门槛的 "标识符放行" 用.

    只在问题里有标识符时才查 (大多数问题没有), 找到一个就停.
    """
    for name in names:
        query = {
            "kb_id": kb_id,
            "owner_id": owner_id,
            "embedding": {"$exists": True},
            "text": {"$regex": re.escape(name), "$options": "i"},
        }
        if await db[CHILDREN].find_one(query, {"_id": 1}) is not None:
            return True
    return False


# Atlas 向量索引的名字和定义. filter 字段让 "只搜这个知识库, 这个主人的块" 在同一次检索里完成,
# 而不是先召回 top-k 再过滤 (过滤完就不到 k 个了)
VECTOR_INDEX = "child_embedding"


def _vector_index_definition(dimensions: int) -> MongoDoc:
    return {
        "fields": [
            {
                "type": "vector",
                "path": "embedding",
                "numDimensions": dimensions,
                "similarity": "dotProduct",
            },
            {"type": "filter", "path": "kb_id"},
            {"type": "filter", "path": "owner_id"},
        ]
    }


async def search_atlas(
    db: Database, owner_id: str, kb_id: str, query: Vector, *, limit: int
) -> list[Candidate]:
    """线上的向量检索: MongoDB Atlas 的 $vectorSearch (近似最近邻, 不用逐个算).

    numCandidates: 先粗选多少个候选再精排出 limit 个, 一般取 limit 的 10-20 倍, 越大越准越慢.
    dotProduct 索引的分数是 (1 + 点积) / 2, 换回点积, 和本地的分数同一个尺度 (阈值才能共用).
    """
    pipeline: list[MongoDoc] = [
        {
            "$vectorSearch": {
                "index": VECTOR_INDEX,
                "path": "embedding",
                "queryVector": query,
                "numCandidates": limit * 15,
                "limit": limit,
                "filter": {"kb_id": kb_id, "owner_id": owner_id},
            }
        },
        {
            "$project": {
                "_id": 0,
                "doc_id": 1,
                "seq": 1,
                "parent_seq": 1,
                "text": 1,
                "score": {"$meta": "vectorSearchScore"},
            }
        },
    ]
    return [
        Candidate(c["doc_id"], c["seq"], c["parent_seq"], c["text"], c["score"] * 2 - 1)
        async for c in await db[CHILDREN].aggregate(pipeline)
    ]


async def get_parents(db: Database, keys: Iterable[ParentKey]) -> dict[ParentKey, Chunk]:
    """按 (文档, 序号) 取父块, 给 composer 组装上下文."""
    wanted = list(set(keys))
    if not wanted:
        return {}
    cursor = db[PARENTS].find(
        {"$or": [{"doc_id": d, "seq": s} for d, s in wanted]},
        {"_id": 0, "doc_id": 1, "seq": 1, "char_start": 1, "char_end": 1, "text": 1, "tokens": 1},
    )
    return {
        (p["doc_id"], p["seq"]): Chunk(
            seq=p["seq"],
            char_start=p["char_start"],
            char_end=p["char_end"],
            text=p["text"],
            tokens=p["tokens"],
        )
        async for p in cursor
    }


async def list_spans(db: Database, doc_id: str) -> list[ParentChunkSpan]:
    """一篇文档的全部块, 父块按顺序排, 子块挂在各自的父块下. 只取位置, 不取文字 (查看页用)."""
    projection = {"_id": 0, "seq": 1, "char_start": 1, "char_end": 1, "tokens": 1}
    children: dict[int, list[ChunkSpan]] = {}
    async for c in (
        db[CHILDREN].find({"doc_id": doc_id}, {**projection, "parent_seq": 1}).sort("seq", 1)
    ):
        children.setdefault(c.pop("parent_seq"), []).append(ChunkSpan(**c))
    return [
        ParentChunkSpan(**p, children=children.get(p["seq"], []))
        async for p in db[PARENTS].find({"doc_id": doc_id}, projection).sort("seq", 1)
    ]


async def delete_by_docs(db: Database, doc_ids: list[str]) -> None:
    if doc_ids:
        kb_ids = await db[PARENTS].distinct("kb_id", {"doc_id": {"$in": doc_ids}})
        for coll in (PARENTS, CHILDREN):
            await db[coll].delete_many({"doc_id": {"$in": doc_ids}})
        await versions.bump(db, kb_ids)


async def ensure_indexes(db: Database) -> None:
    """(doc_id, seq) 唯一: 它是块的自然键, 覆盖写入靠它定位; 按文档列出, 按文档删除也都走这个索引.

    本地检索按 (kb_id, owner_id) 读整个知识库的向量: 给它一个索引.
    线上 (Atlas) 另建一个向量索引. 它是 "搜索索引", 和普通索引是两套东西, 只有 Atlas 支持;
    建索引是异步的 (几十秒后才能用), 已经存在时 Atlas 会报错, 忽略即可.
    """
    for coll in (PARENTS, CHILDREN):
        await db[coll].create_index([("doc_id", 1), ("seq", 1)], unique=True)
    await db[CHILDREN].create_index([("kb_id", 1), ("owner_id", 1)])
    settings = get_settings()
    if settings.vector_search == "atlas":
        try:
            await db[CHILDREN].create_search_index(
                {
                    "name": VECTOR_INDEX,
                    "type": "vectorSearch",
                    "definition": _vector_index_definition(settings.embedding_dimensions),
                }
            )
        except OperationFailure as e:
            if "already exists" not in str(e):
                raise
