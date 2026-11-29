"""自适应的一轮: 后台准备下一步时的进度, 推给正在等的那个页面 (GET /learn/rounds/{id}/events, SSE).

    后台准备 (prepare.py)                       推送接口 (round.watch)
    ─────────────────────                      ─────────────────────
    begin(round_id)          ─┐
    图里的 decide 节点报一步    ├─ Run.stages ──▶  follow(): 一步一个 progress 事件
      (get_stream_writer)     │
    finish(round_id)         ─┘                  结束 → 读一次状态, 发 round 事件

只在一个进程里: 后台准备和推送接口落在同一个实例上时, 一步一步推;
落在不同实例上 (以后开了多个实例), 推送接口找不到这里的记录, 退回每半秒读一次索引卡, 好了再推.
两种情况前端拿到的都是 "好了以后的状态", 差别只是中间有没有一步一步的进度.
"""

import asyncio
import time
from collections.abc import AsyncIterator


class Run:
    """一次后台准备: 报过的几步 + 结束了没有. 订阅的人随时来, 都从第一步开始读."""

    def __init__(self) -> None:
        self.stages: list[str] = []
        self.done = False
        self._wake = asyncio.Event()

    def push(self, stage: str) -> None:
        self.stages.append(stage)
        self._wake.set()

    def finish(self) -> None:
        self.done = True
        self._wake.set()

    async def follow(self, deadline: float) -> AsyncIterator[str]:
        """一步一步读, 直到结束或者到了 deadline (time.monotonic 的时刻).

        先 clear 再看有没有新的: 看的过程中 (yield 出去时) 有人 push, 事件会被重新 set,
        下面的 wait 立刻返回, 不会漏掉.
        """
        seen = 0
        while True:
            self._wake.clear()
            while seen < len(self.stages):
                yield self.stages[seen]
                seen += 1
            if self.done:
                return
            left = deadline - time.monotonic()
            if left <= 0:
                return
            try:
                await asyncio.wait_for(self._wake.wait(), left)
            except TimeoutError:
                return


_RUNS: dict[str, Run] = {}


def begin(round_id: str) -> Run:
    run = _RUNS[round_id] = Run()
    return run


def finish(round_id: str, run: Run) -> None:
    run.finish()
    if _RUNS.get(round_id) is run:
        del _RUNS[round_id]


def current(round_id: str) -> Run | None:
    """这个进程里正在准备这一轮吗 (在别的实例上准备的, 这里看不到)."""
    return _RUNS.get(round_id)
