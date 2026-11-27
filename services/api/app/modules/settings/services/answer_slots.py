"""每人同时在出的回答数上限 (config.max_concurrent_answers, 默认 2).

为什么要: 一次回答要占着一个模型请求 5-20 秒. 正常人一次只等一个 (最多再开一个标签页);
脚本可以同时开几十个, 一个人就占满我们在模型服务商那里的并发名额, 别人都在排队.
免费次数管的是 "一天多少", 管不住 "同一时刻多少", 所以单独一道.

为什么存在 MongoDB 而不是进程内存: 线上可能有几个实例, 同一个人的请求会落到不同的实例上.

两种用法:
  take()      流式回答用: 名额要跟着回答流走, 路由函数返回以后流还在写. 由流结束 (写完 / 出错 /
              用户断开) 时调 Slot.release() 归还, 见 ask/services/ask.py
  hold()      普通请求用 (开一轮练习, 出卷, 出编程题, 批改): async with 包住整个处理过程

进程崩了来不及归还: 名额带到期时间 (answer_slot_seconds), 到期自动作废 (见 repositories/answer_slots.py).
"""

import secrets
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import UTC, datetime, timedelta

import anyio

from app.core.config import get_settings
from app.core.db import Database
from app.core.errors import TooManyAnswersError
from app.core.logs import LogEvent, log_event
from app.modules.settings.repositories import answer_slots as repo


class Slot:
    """占着的一个名额. release() 可以调多次, 只还一次."""

    def __init__(self, db: Database, user_id: str, slot_id: str) -> None:
        self._db = db
        self._user_id = user_id
        self._slot_id = slot_id
        self._released = False

    async def release(self) -> None:
        if self._released:
            return
        self._released = True
        # shield: 用户断开时整个请求正在被取消, 不挡住的话, 这次写库的 await 会立刻再被取消一次,
        # 名额就只能等到期了
        with anyio.CancelScope(shield=True):
            await repo.give_back(self._db, self._user_id, self._slot_id)


async def take(db: Database, user_id: str, now: datetime | None = None) -> Slot:
    """占一个名额; 满了抛 TooManyAnswersError (429)."""
    settings = get_settings()
    now = now or datetime.now(UTC)
    slot_id = secrets.token_hex(8)
    limit = settings.max_concurrent_answers
    expires = now + timedelta(seconds=settings.answer_slot_seconds)
    if not await repo.take(db, user_id, slot_id, limit, now, expires):
        log_event(LogEvent.TOO_MANY_ANSWERS, user=user_id, limit=limit)
        raise TooManyAnswersError(
            f"already {limit} answers in progress; wait for one to finish",
            details={"limit": limit},
        )
    return Slot(db, user_id, slot_id)


@asynccontextmanager
async def hold(db: Database, user_id: str) -> AsyncIterator[None]:
    """async with hold(db, user_id): ... 整个处理过程占一个名额, 结束 (包括出错) 时归还."""
    slot = await take(db, user_id)
    try:
        yield
    finally:
        await slot.release()
