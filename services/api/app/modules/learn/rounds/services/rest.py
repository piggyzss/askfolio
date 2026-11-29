"""固定的一轮: 开局之后, 在后台写其余的题.

开局 (round.start_round) 只等前两道题写好 (graph/nodes.py 的 FIRST_BATCH), 马上返回第 1 题;
然后在这里起一个后台任务写第 3 题以后的, 写好存到索引卡上 (learn_rounds.rest).
轮到第 3 题时, 图里的 make_question 通过 RoundRest.take 取:

    这个进程里的任务还在写  → 等它写完 (用户答得比模型写得还快时才会等)
    已经写完              → 从索引卡上读 (下一次交答案落在别的实例上也读得到)
    都没有                → 返回 None, make_question 当场写 (写失败了 / 进程重启了 / 别的实例还在写)

最后一种会多花一次出题的钱, 但这一轮总能接着做下去. 后台任务不碰存档 (存档只由处理请求的那条路往前推),
所以不会和交答案抢着写同一轮的存档.
"""

import asyncio
from collections.abc import Awaitable, Callable
from typing import cast

from app.core.db import Database
from app.core.logs import LogEvent, log_event
from app.modules.learn.graph.state import Question
from app.modules.learn.repositories import rounds as learn_rounds

# 正在写的: 一轮一个任务. 留着引用, 不然事件循环只持有弱引用, 任务可能被回收
_WRITING: dict[str, asyncio.Task[list[Question]]] = {}


def start(db: Database, round_id: str, write: Callable[[], Awaitable[list[Question]]]) -> None:
    """起一个后台任务: write() 写其余的题, 写好存到索引卡上. 不等它."""

    async def run() -> list[Question]:
        questions = await write()
        await learn_rounds.set_rest(db, round_id, cast(list[dict[str, object]], questions))
        return questions

    task = asyncio.create_task(run())
    _WRITING[round_id] = task
    task.add_done_callback(lambda t: _done(round_id, t))


def _done(round_id: str, task: asyncio.Task[list[Question]]) -> None:
    _WRITING.pop(round_id, None)
    if not task.cancelled() and task.exception() is not None:
        log_event(LogEvent.LEARN_REST_FAILED, round=round_id, error=str(task.exception()))


async def drain() -> None:
    """等所有后台写题跑完 (测试用)."""
    while _WRITING:
        await asyncio.gather(*list(_WRITING.values()), return_exceptions=True)


class RoundRest:
    """图的 RestOfRound 接口 (graph/ports.py) 的真实现."""

    def __init__(self, db: Database) -> None:
        self._db = db

    async def take(self, round_id: str) -> list[Question] | None:
        task = _WRITING.get(round_id)
        if task is not None:
            try:
                # shield: 这次交答案的请求被取消 (用户关了页面) 时, 不连带取消后台写题
                return await asyncio.shield(task)
            except Exception:
                return None  # 已经记过日志 (_done); 由 make_question 当场写
        rest = await learn_rounds.get_rest(self._db, round_id)
        return cast(list[Question], rest) if rest else None
