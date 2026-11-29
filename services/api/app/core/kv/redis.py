"""共享状态的 Redis 实现 (配了 ASKFOLIO_REDIS_URL 时用).

Redis 是一个放在内存里的键值服务: 所有数据在内存, 每个命令都是原子的, 一次操作不到 1 毫秒.
这里用到它的三样东西:

  缓存      SET key value EX 秒数         值带过期时间, 到点 Redis 自己删
  锁        SET key owner NX EX 秒数      NX = 只在键不存在时才写: 一条命令完成「看有没有人 + 占住」
  信号量    有序集合 (ZSET)                成员 = 持有者 id, 分数 = 到期的时刻 (时间戳)

信号量要「删掉过期的 → 数一数 → 不满就加进去」三步, 分开发三条命令的话,
两个实例可能同时数到 N-1, 然后都加进去 (超了). 所以三步写成一段 Lua 脚本:
Redis 执行脚本时不会插入别的命令, 整段是原子的.

释放锁也用脚本: 「是我的才删」要先读再删, 两步之间锁可能已经过期、被别人抢走.

所有键都加 askfolio: 前缀: 同一个 Redis 也可能给别的服务用, 前缀让键不会撞, 也方便按前缀查看.
"""

import time

from redis.asyncio import Redis

PREFIX = "askfolio:"

# KEYS[1] 信号量; ARGV: 现在, 到期时刻, 上限, 持有者
_ACQUIRE = """
redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', ARGV[1])
if redis.call('ZCARD', KEYS[1]) < tonumber(ARGV[3]) then
  redis.call('ZADD', KEYS[1], ARGV[2], ARGV[4])
  -- 整个键在最晚的那个名额到期时删掉 (没人用的信号量不留在内存里)
  local last = redis.call('ZRANGE', KEYS[1], -1, -1, 'WITHSCORES')
  redis.call('PEXPIREAT', KEYS[1], math.ceil(tonumber(last[2]) * 1000))
  return 1
end
return 0
"""

# KEYS[1] 锁; ARGV[1] 持有者
_UNLOCK = """
if redis.call('GET', KEYS[1]) == ARGV[1] then
  return redis.call('DEL', KEYS[1])
end
return 0
"""


class RedisKV:
    name = "redis"

    def __init__(self, url: str) -> None:
        # 连接池在客户端里, 全进程共用一个. 超时设短: Redis 正常都是毫秒级, 卡住多半是连不上,
        # 早点失败交给调用方降级 (缓存当没命中, 闸门放行), 不要把请求拖住
        self._r = Redis.from_url(url, socket_timeout=1.0, socket_connect_timeout=1.0)
        self._acquire = self._r.register_script(_ACQUIRE)
        self._unlock = self._r.register_script(_UNLOCK)

    # - 缓存 -
    async def get(self, key: str) -> bytes | None:
        value = await self._r.get(PREFIX + key)
        if value is None:
            return None
        return (
            value.encode() if isinstance(value, str) else bytes(value)
        )  # 没设 decode_responses, 实际总是 bytes

    async def set(self, key: str, value: bytes, ttl: float) -> None:
        await self._r.set(PREFIX + key, value, px=max(1, int(ttl * 1000)))

    async def delete(self, key: str) -> None:
        await self._r.delete(PREFIX + key)

    # - 锁 -
    async def try_lock(self, key: str, owner: str, ttl: float) -> bool:
        return bool(
            await self._r.set(PREFIX + "lock:" + key, owner, nx=True, px=max(1, int(ttl * 1000)))
        )

    async def unlock(self, key: str, owner: str) -> None:
        await self._unlock(keys=[PREFIX + "lock:" + key], args=[owner])

    # - 信号量 -
    async def acquire(self, name: str, holder: str, limit: int, ttl: float) -> bool:
        if limit <= 0:
            return False
        now = time.time()
        got = await self._acquire(
            keys=[PREFIX + "sem:" + name], args=[now, now + ttl, limit, holder]
        )
        return bool(got)

    async def release(self, name: str, holder: str) -> None:
        await self._r.zrem(PREFIX + "sem:" + name, holder)

    async def holders(self, name: str) -> int:
        return int(await self._r.zcount(PREFIX + "sem:" + name, f"({time.time()}", "+inf"))

    async def close(self) -> None:
        await self._r.aclose()
