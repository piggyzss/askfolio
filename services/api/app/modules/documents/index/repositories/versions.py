"""知识库的内容版本号: 这个知识库里能被检索到的东西每变一次, 版本号加一.

    kb_content_versions   { _id: kb_id, v: 3 }

给缓存用 (documents/services/retrieval.py): 检索结果的缓存键里带版本号.
文档加了、删了、重新处理了 → 版本号变 → 新的键找不到旧结果 → 重新检索.
旧的那批缓存不用一条条去删, 到期自己消失. 这比「内容变了就去删相关的缓存」可靠得多:
删缓存要知道「哪些键和这个知识库有关」, 漏一个就会一直返回过期的结果.

为什么在块的仓库里加一 (chunks.py 的写入函数都调 bump), 不在「上传 / 删除」的业务代码里:
能改变检索结果的只有块的写入和删除, 这里是唯一的出口; 业务路径有很多条 (上传、重试、
网页导入、拍照、删文档、换向量模型的重算), 在每条路上记得加一很容易漏.

为什么存在 MongoDB 而不是缓存里: 版本号丢了就会从 0 重新数, 正好对上版本 0 时的旧缓存,
返回过期的结果. 它必须和数据一样持久.
"""

from collections.abc import Iterable

from app.core.db import Database

COLLECTION = "kb_content_versions"


async def bump(db: Database, kb_ids: Iterable[str]) -> None:
    for kb_id in set(kb_ids):
        await db[COLLECTION].update_one({"_id": kb_id}, {"$inc": {"v": 1}}, upsert=True)


async def get(db: Database, kb_id: str) -> int:
    doc = await db[COLLECTION].find_one({"_id": kb_id})
    return int(doc["v"]) if doc else 0


async def ensure_indexes(db: Database) -> None:
    return None  # 只按 _id 查, 不用另建索引
