"""一次性迁移: 给检索上线 (Day 6) 之前就处理好的文档补上向量.

运行: cd services/api && uv run python scripts/backfill_embeddings.py
线上: 在 Railway 的服务里运行同一条命令 (railway run, 或服务的 Shell), 读的是线上的环境变量.

脚本只负责 "排队": 给每份缺向量的文档放一张 embed_document 任务单, 真正的计算由运行中的
API 服务里的后台 worker 慢慢做 (被限流时会等). 所以 API 服务要在运行, 而且 worker 是开着的.
可以重复运行: 入队是幂等的; 上次补失败了的任务会被重新排队.

为什么不放在每次启动里: 找 "缺向量的文档" 要扫一遍所有子块 (没有索引能帮上忙),
放在启动路径上会拖慢每一次部署; 而这件事只需要做一次.
"""

import asyncio

from app import db as database
from app.config import get_settings
from app.services.indexing import backfill_embeddings


async def main() -> None:
    settings = get_settings()
    await database.connect(settings.mongo_url, settings.db_name)
    try:
        queued = await backfill_embeddings(database.get_db())
    finally:
        await database.disconnect()
    print(f"queued {queued} documents to backfill embeddings")


if __name__ == "__main__":
    asyncio.run(main())
