"""共享状态 (缓存 / 锁 / 信号量): 接口在 base.py, 两种实现在 mongo.py 和 redis.py.

    from app.core import kv
    store = kv.get()                       # 按配置: 有 ASKFOLIO_REDIS_URL 用 Redis, 否则用 MongoDB
    await store.set("k", b"v", ttl=60)

用哪一种只看配置, 业务代码不知道也不关心 - 和 app/llm 里「换模型服务商只改环境变量」是同一个思路.

降级: 共享状态出问题 (Redis 连不上) 不能让整个服务跟着挂. 缓存用 cached_get / cached_set:
出错就当没命中 / 没写进去, 记一条日志 (L0003), 请求照常走慢路. 锁和信号量的出错怎么处理,
由各自的调用方决定 (闸门放行、每日 Agent 跳过这一轮), 见调用处.
"""

from app.core.config import get_settings
from app.core.db import get_db
from app.core.kv.base import KV
from app.core.logs import LogEvent, log_event

__all__ = ["KV", "cached_get", "cached_set", "close", "get", "reset"]

_redis: KV | None = None


def get() -> KV:
    """当前的共享状态. Mongo 版很轻 (只包着数据库连接), 每次新建; Redis 版有连接池, 进程里只建一个."""
    global _redis
    url = get_settings().redis_url
    if url is None:
        from app.core.kv.mongo import MongoKV

        return MongoKV(get_db())
    if _redis is None:
        from app.core.kv.redis import RedisKV

        _redis = RedisKV(url.get_secret_value())
    return _redis


async def close() -> None:
    """关机时关掉 Redis 的连接池 (main.py 的 lifespan)."""
    global _redis
    if _redis is not None:
        await _redis.close()
        _redis = None


def reset() -> None:
    """测试换配置以后调: 丢掉旧的 Redis 客户端 (不关连接, 测试进程马上就结束)."""
    global _redis
    _redis = None


async def cached_get(key: str) -> bytes | None:
    try:
        return await get().get(key)
    except Exception as e:  # 缓存坏了只是变慢, 不能变成错误
        log_event(LogEvent.KV_UNAVAILABLE, op="get", error=repr(e))
        return None


async def cached_set(key: str, value: bytes, ttl: float) -> None:
    try:
        await get().set(key, value, ttl)
    except Exception as e:
        log_event(LogEvent.KV_UNAVAILABLE, op="set", error=repr(e))
