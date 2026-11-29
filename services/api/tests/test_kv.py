"""共享状态 (app/core/kv): 同一组测试分别跑 MongoDB 和 Redis 两种实现, 保证两边行为一样.

Redis 那一组要有一个 Redis: 设 ASKFOLIO_TEST_REDIS_URL (本地例: docker run -d -p 6380:6379 redis:8,
再设 redis://localhost:6380/15; CI 里有 redis 服务). 没设就跳过, 不算失败.
测试用第 15 号库, 每个测试前清空, 不会碰到别的数据.
"""

import asyncio
import os

import pytest
from app.core import kv
from app.core.kv.mongo import MongoKV
from app.core.kv.redis import RedisKV

REDIS_URL = os.environ.get("ASKFOLIO_TEST_REDIS_URL")


@pytest.fixture(params=["mongo", "redis"])
async def store(request, db):
    if request.param == "mongo":
        yield MongoKV(db)
        return
    if not REDIS_URL:
        pytest.skip("ASKFOLIO_TEST_REDIS_URL not set")
    r = RedisKV(REDIS_URL)
    await r._r.flushdb()
    yield r
    await r.close()


async def test_cache_round_trip_and_expiry(store):
    assert await store.get("a") is None
    await store.set("a", b"\x00\x01hello", ttl=60)
    assert await store.get("a") == b"\x00\x01hello"
    await store.set("a", b"new", ttl=60)  # 覆盖
    assert await store.get("a") == b"new"
    await store.set("short", b"x", ttl=0.2)
    await asyncio.sleep(0.4)
    assert await store.get("short") is None  # 到期就当不存在 (Mongo 的 TTL 线程还没来得及删也一样)
    await store.delete("a")
    assert await store.get("a") is None


async def test_lock_has_one_owner_until_released_or_expired(store):
    assert await store.try_lock("sweep", "A", ttl=60)
    assert not await store.try_lock("sweep", "B", ttl=60)
    await store.unlock("sweep", "B")  # 不是 B 的锁: 不能删掉
    assert not await store.try_lock("sweep", "B", ttl=60)
    await store.unlock("sweep", "A")
    assert await store.try_lock("sweep", "B", ttl=0.2)
    await asyncio.sleep(0.4)
    assert await store.try_lock("sweep", "C", ttl=60)  # B 崩了没释放: 到期后别人能接手


async def test_semaphore_admits_at_most_limit_even_when_racing(store):
    results = await asyncio.gather(*(store.acquire("llm", f"h{i}", 3, 60) for i in range(10)))
    assert sum(results) == 3  # 10 个同时抢 3 个名额: 恰好 3 个占到
    assert await store.holders("llm") == 3
    winner = next(f"h{i}" for i, ok in enumerate(results) if ok)
    await store.release("llm", winner)
    assert await store.holders("llm") == 2
    assert await store.acquire("llm", "late", 3, 60)
    assert not await store.acquire("llm", "later", 3, 60)


async def test_semaphore_slots_expire(store):
    assert await store.acquire("s", "crashed", 1, 0.2)
    assert not await store.acquire("s", "next", 1, 60)
    await asyncio.sleep(0.4)
    assert await store.acquire("s", "next", 1, 60)  # 进程崩了没还的名额, 到期作废


async def test_cache_helpers_fall_back_when_the_store_is_down(client, monkeypatch, caplog):
    class Broken:
        name = "broken"

        async def get(self, key):
            raise ConnectionError("redis is down")

        async def set(self, key, value, ttl):
            raise ConnectionError("redis is down")

    monkeypatch.setattr(kv, "get", lambda: Broken())
    assert await kv.cached_get("k") is None  # 当没命中, 不抛
    await kv.cached_set("k", b"v", 60)
    assert "L0003" in caplog.text
