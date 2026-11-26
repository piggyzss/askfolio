"""学习链路的存档器 (LangGraph checkpointer): 把每一轮的状态存进 MongoDB, 停下后能接着跑.

用官方的 MongoDBSaver (langgraph-checkpoint-mongodb). 它只接受**同步**的 MongoClient,
异步方法 (aget_tuple, aput …) 是把同步方法放进线程池里跑, 不会卡住事件循环.
这是官方现在给异步程序的用法:
  - MongoDB 的 Python 团队在 0.3.0 删掉了单独的异步版 AsyncMongoDBSaver, 理由是它没带来真正的并发
    (jira.mongodb.org/browse/INTPYTHON-690, INTPYTHON-725);
  - PyMongo 的迁移指南对 "只能用同步驱动" 的情况, 建议的就是 run_in_executor (放进线程池).
所以它不能和 app/core/db.py 的异步客户端共用, 另开一个同步客户端, 连接池上限设小:
存档器只在开一轮, 每交一次答案时读写几次.

线程池也要自己的一个 (_OwnPoolSaver): 官方实现用的是事件循环的 "默认线程池",
和解析 PDF / DOCX 的线程共用 (只有 CPU 核数 + 4 个线程). 解析超时以后线程并不会停,
几个解析卡住的文件就能把默认池占满, 那时每个学习请求都卡在读写存档上.

存在和业务数据同一个库里, 两个集合:
  learn_checkpoints        每走完一个节点存一份完整状态 (按 thread_id = 这一轮的 id 区分)
  learn_checkpoint_writes  节点执行中途的写入 (比如 interrupt 的信息), 恢复时要用
"""

import asyncio
from collections.abc import AsyncIterator, Callable, Sequence
from concurrent.futures import ThreadPoolExecutor
from typing import Any

from langchain_core.runnables import RunnableConfig
from langgraph.checkpoint.base import (
    BaseCheckpointSaver,
    ChannelVersions,
    Checkpoint,
    CheckpointMetadata,
    CheckpointTuple,
)
from langgraph.checkpoint.mongodb import MongoDBSaver
from pymongo import MongoClient

CHECKPOINTS = "learn_checkpoints"
WRITES = "learn_checkpoint_writes"
# 存档留多久: 一轮做到一半放着不管, 30 天后自动删掉 (MongoDB 的 TTL 索引, 按每份存档的写入时间算)
TTL_SECONDS = 30 * 24 * 3600
POOL_SIZE = 10

_saver: MongoDBSaver | None = None


class _OwnPoolSaver(MongoDBSaver):
    """和 MongoDBSaver 一样, 只是异步方法在自己的线程池里跑 (理由见文件开头)."""

    def __init__(self, *args: Any, **kwargs: Any) -> None:
        super().__init__(*args, **kwargs)
        self._pool = ThreadPoolExecutor(max_workers=POOL_SIZE, thread_name_prefix="checkpoint")

    async def _run[T](self, fn: Callable[..., T], *args: Any) -> T:
        return await asyncio.get_running_loop().run_in_executor(self._pool, fn, *args)

    async def aget_tuple(self, config: RunnableConfig) -> CheckpointTuple | None:
        return await self._run(self.get_tuple, config)

    async def alist(
        self,
        config: RunnableConfig | None,
        *,
        filter: dict[str, Any] | None = None,
        before: RunnableConfig | None = None,
        limit: int | None = None,
    ) -> AsyncIterator[CheckpointTuple]:
        def collect() -> list[CheckpointTuple]:
            return list(self.list(config, filter=filter, before=before, limit=limit))

        for item in await self._run(collect):
            yield item

    async def aput(
        self,
        config: RunnableConfig,
        checkpoint: Checkpoint,
        metadata: CheckpointMetadata,
        new_versions: ChannelVersions,
    ) -> RunnableConfig:
        return await self._run(self.put, config, checkpoint, metadata, new_versions)

    async def aput_writes(
        self,
        config: RunnableConfig,
        writes: Sequence[tuple[str, Any]],
        task_id: str,
        task_path: str = "",
    ) -> None:
        await self._run(self.put_writes, config, writes, task_id, task_path)

    async def adelete_thread(self, thread_id: str) -> None:
        await self._run(self.delete_thread, thread_id)

    def close_pool(self) -> None:
        self._pool.shutdown(wait=False)


def _open(mongo_url: str, db_name: str) -> MongoDBSaver:
    # tz_aware: 和 app/core/db.py 一样, 读回来的时间带时区
    client: MongoClient[dict[str, object]] = MongoClient(
        mongo_url, maxPoolSize=POOL_SIZE, tz_aware=True
    )
    # 构造时会建索引 (同步调用), 所以整个函数放进线程里跑, 见 connect
    return _OwnPoolSaver(
        client,
        db_name=db_name,
        checkpoint_collection_name=CHECKPOINTS,
        writes_collection_name=WRITES,
        ttl=TTL_SECONDS,
    )


async def connect(mongo_url: str, db_name: str) -> None:
    """应用启动时建一次 (和数据库连接一样, 见 main.py 的 lifespan)."""
    global _saver
    _saver = await asyncio.to_thread(_open, mongo_url, db_name)


async def disconnect() -> None:
    global _saver
    if _saver is not None:
        await asyncio.to_thread(_saver.client.close)
        if isinstance(_saver, _OwnPoolSaver):
            _saver.close_pool()
    _saver = None


def get_checkpointer() -> BaseCheckpointSaver[str]:
    """FastAPI 依赖. 测试里用 dependency_overrides 换成内存的 (InMemorySaver)."""
    if _saver is None:
        raise RuntimeError("checkpointer not initialised; did lifespan run?")
    return _saver
