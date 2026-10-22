"""数据库连接的生命周期管理。

关键点：连接池在应用启动时建一次，不是每个请求建一次。
Motor 的 AsyncIOMotorClient 本身就是带连接池的，全局共享一个实例即可。
"""

from typing import Any

from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorDatabase

# Motor 的类型是泛型的：一个集合里装的是什么形状的文档。
# Mongo 文档本质是 dict[str, Any]，所以这里收口成两个别名，
# 全项目统一用它们，不要到处写裸的 AsyncIOMotorDatabase。
MongoDoc = dict[str, Any]
Database = AsyncIOMotorDatabase[MongoDoc]

_client: AsyncIOMotorClient[MongoDoc] | None = None
_db: Database | None = None


async def connect(mongo_url: str, db_name: str) -> None:
    global _client, _db
    # tz_aware=True 很关键：不加的话，pymongo 读回来的时间是 naive 的（丢了时区），
    # 前端 new Date("2026-10-21T08:00:00") 会按**本地时区**解析，白白差 8 小时。
    _client = AsyncIOMotorClient(mongo_url, tz_aware=True)
    _db = _client[db_name]
    await _client.admin.command("ping")  # 启动即验证，别等第一个请求才发现连不上


async def disconnect() -> None:
    global _client, _db
    if _client is not None:
        _client.close()
    _client, _db = None, None


def get_db() -> Database:
    if _db is None:
        raise RuntimeError("database not initialised; did lifespan run?")
    return _db
