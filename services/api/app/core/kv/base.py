"""共享状态的接口: 多个实例都要看到同一份的「小而快」的数据.

三种用法, 一个接口:

  缓存      get / set / delete         带过期时间的键值 (值是 bytes, 怎么编码由调用方定)
  锁        try_lock / unlock          同一时刻只许一个实例做某件事 (每日 Agent 的扫描、给某个人跑一次)
  信号量    acquire / release          同一时刻最多 N 个持有者 (全局模型闸门、每人同时在出的回答)

为什么要「共享」: 线上会开不止一个实例 (scale-checklist 阶段 2). 放在进程内存里的缓存、计数,
每个实例各有一份, 互相看不见: 限流会变成「每个实例各限 N 个」, 锁也锁不住别的实例.

两种实现 (app/core/kv/__init__.py 按配置选):
  MongoKV   默认. 用已经有的 MongoDB (带 TTL 索引的集合), 不多一个要维护的服务
  RedisKV   配了 ASKFOLIO_REDIS_URL 时. 内存里的数据结构, 每次操作不到 1 毫秒, 量大时更合适

所有的「过期」都用秒数 (ttl), 到期的键一律当作不存在: 进程崩了来不及删的锁、名额, 到期自己作废.
"""

from typing import Protocol


class KV(Protocol):
    name: str  # "mongo" / "redis": 日志和测试里区分是哪一种

    # - 缓存 -
    async def get(self, key: str) -> bytes | None:
        """没有、或者已经过期: None."""
        ...

    async def set(self, key: str, value: bytes, ttl: float) -> None: ...

    async def delete(self, key: str) -> None: ...

    # - 锁 -
    async def try_lock(self, key: str, owner: str, ttl: float) -> bool:
        """抢锁: 没人持有 (或者上一个持有者的锁已经过期) 就抢到, 返回 True. 不等待."""
        ...

    async def unlock(self, key: str, owner: str) -> None:
        """只释放自己持有的那把 (owner 对得上): 锁过期后被别人抢走了, 不能把别人的锁删掉."""
        ...

    # - 信号量 -
    async def acquire(self, name: str, holder: str, limit: int, ttl: float) -> bool:
        """占一个名额: 没过期的持有者不到 limit 个就占到, 返回 True. 不等待 (等待由调用方循环)."""
        ...

    async def release(self, name: str, holder: str) -> None: ...

    async def holders(self, name: str) -> int:
        """现在有几个没过期的持有者. 给面板、测试和排查用."""
        ...

    async def close(self) -> None: ...
