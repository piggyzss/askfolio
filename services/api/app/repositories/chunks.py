"""切块的数据访问层: parent_chunks 和 child_chunks 两个集合.

  parent_chunks   doc_id, kb_id, owner_id, seq, char_start, char_end, text, tokens
  child_chunks    同上 + parent_seq (Day 6 再加 embedding, 向量索引只建在这里)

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

from collections.abc import Sequence

from pymongo import ReplaceOne

from app.db import Database, MongoDoc
from app.models import ChunkSpan, Document, ParentChunkSpan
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
        for coll in (PARENTS, CHILDREN):
            await db[coll].delete_many({"doc_id": {"$in": doc_ids}})


async def ensure_indexes(db: Database) -> None:
    """(doc_id, seq) 唯一: 它是块的自然键, 覆盖写入靠它定位; 按文档列出, 按文档删除也都走这个索引.

    Day 6 在 child_chunks 上加向量索引.
    """
    for coll in (PARENTS, CHILDREN):
        await db[coll].create_index([("doc_id", 1), ("seq", 1)], unique=True)
