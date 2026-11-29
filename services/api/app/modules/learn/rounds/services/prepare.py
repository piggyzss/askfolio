"""自适应的一轮: 在后台准备下一步 (模型决定下一题 / 讲解卡 / 结束), 交答案的请求不用等它.

谁来启动: 交完答案 (round.answer), 或读状态时发现停在 decide 之前又没人在准备 (round.get_round).
"""

import asyncio
from datetime import UTC, datetime

from app.core.db import Database
from app.core.logs import LogEvent, log_event
from app.modules.learn.repositories import rounds as learn_rounds
from app.modules.learn.rounds.services import events
from app.modules.learn.rounds.services import view as learn_view
from app.modules.learn.rounds.services.setup import (
    MAX_CALLS_ADAPTIVE,
    WRAP_UP_MARGIN,
    Learning,
    build_graph,
    config,
    round_lease,
    round_usage,
)
from app.modules.learn.services import report as learn_report

# 后台准备下一步的任务: 留着引用, 不然事件循环只持有弱引用, 任务可能被回收 (asyncio 文档的提醒)
_PREPARING: set[asyncio.Task[None]] = set()


def start_preparing(db: Database, learning: Learning, owner_id: str, round_id: str) -> None:
    """调用方已经认领了 (waiting=busy). 不等它: 请求先返回, 任务在同一个事件循环里接着跑."""
    task = asyncio.create_task(_prepare(db, learning, owner_id, round_id))
    _PREPARING.add(task)
    task.add_done_callback(_PREPARING.discard)


async def drain_preparing() -> None:
    """等所有后台准备跑完 (测试用: 交完答案后等下一题准备好)."""
    while _PREPARING:
        await asyncio.gather(*list(_PREPARING), return_exceptions=True)


async def _prepare(db: Database, learning: Learning, owner_id: str, round_id: str) -> None:
    """在后台让图从 decide 接着跑: 模型决定下一步, 停在下一题 / 讲解卡; 练完了就生成新报告.

    用 astream(stream_mode="custom") 而不是 ainvoke: decide 节点用 get_stream_writer() 报的每一步
    ("在想下一题", "换一种问法" …) 从这里转给推送接口 (events.py), 正在等的页面一步一步看到.

    失败了 (模型超时, 输出用不了): 记日志, waiting 退回 prep, 隔几秒后再试
    (推送接口或下一次读状态会重新认领). 调用次数快到上限时, 先在状态里写 wrap_up: decide 不再问模型, 直接收尾.
    """
    run = events.begin(round_id)
    try:
        card = await learn_rounds.get_owned(db, owner_id, round_id)
        if card is None:
            return
        kb_id = card["kb_id"]
        lease = await round_lease(db, learning, owner_id, card)
        usage = round_usage(db, owner_id, kb_id, lease, round_id)
        graph = build_graph(learning, db, owner_id, learning.tutor(lease.gateway, usage), True)
        cfg = config(round_id)
        if card.get("llm_calls", 0) >= MAX_CALLS_ADAPTIVE - WRAP_UP_MARGIN:
            await graph.aupdate_state(cfg, {"wrap_up": True})
        async for chunk in graph.astream(None, cfg, stream_mode="custom"):
            if isinstance(chunk, dict) and isinstance(chunk.get("stage"), str):
                run.push(chunk["stage"])
        view = learn_view.round_view(await graph.aget_state(cfg), round_id, kb_id)
        await learn_rounds.advance(db, round_id, learn_view.waiting_step(view), datetime.now(UTC))
        # 准备好了: 推送接口读到 "结束", 去读一次状态推给页面. 报告在后面接着生成, 页面不用等它
        events.finish(round_id, run)
        # 先把这一轮标成做完, 再生成报告: 章节的软状态看 "最近一轮做完没有",
        # 顺序反了, 刚练的几节在新报告里全是 "还在学"
        if view.status == "finished":
            await _new_report(db, learning, owner_id, kb_id, card.get("locale", "en"))
    except Exception as e:
        log_event(LogEvent.LEARN_PREPARE_FAILED, round=round_id, error=str(e))
        await learn_rounds.retry_prepare_later(db, round_id, datetime.now(UTC))
    finally:
        events.finish(round_id, run)


async def _new_report(
    db: Database, learning: Learning, owner_id: str, kb_id: str, locale: str
) -> None:
    """自适应的一轮练完: 生成一份新报告 (和手动点 "生成" 一样, 存快照, 和上一份比).
    报告只是锦上添花: 失败了不影响这一轮的收获 (点评失败的情况 generate 自己会处理)."""
    gateway = None if learning.demo else learning.platform
    try:
        await learn_report.generate(db, owner_id, kb_id, locale=locale, gateway=gateway)
    except Exception as e:
        log_event(LogEvent.LEARN_REPORT_FAILED, kb=kb_id, error=str(e))
