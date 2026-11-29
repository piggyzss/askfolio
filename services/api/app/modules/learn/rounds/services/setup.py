"""一轮练习的装配: 要用到的外部东西 (Learning), 建图, 用谁的 key, 记用量, 调用次数上限.

开一轮 / 交答案 (round.py) 和后台准备下一步 (prepare.py) 都从这里拿.
"""

from collections.abc import Callable
from dataclasses import dataclass
from typing import Any

from langchain_core.runnables import RunnableConfig
from langgraph.checkpoint.base import BaseCheckpointSaver
from langgraph.graph.state import CompiledStateGraph

from app.core.db import Database
from app.llm import LLMGateway
from app.llm.structured import UsageHook
from app.modules.learn.graph import adaptive
from app.modules.learn.graph.graph import build_round_graph
from app.modules.learn.graph.ports import PassageSource, Tutor
from app.modules.learn.graph.state import RoundState
from app.modules.learn.repositories import rounds as learn_rounds
from app.modules.learn.rounds.services.rest import RoundRest
from app.modules.learn.services.models import LearnModels
from app.modules.settings import api as llm_access

Graph = CompiledStateGraph[RoundState]

# 一轮最多调几次模型: 出题 1 次 + 10 道题各 (批改 2 次 + 追问 1 次) = 31, 留一些给出错重试
MAX_CALLS_PER_ROUND = 40
# 自适应的一轮: 每题决策出题 1 次 + 批改追问最多 2 次, 15 道约 45 次
MAX_CALLS_ADAPTIVE = 50
# 离上限还剩这么多次时, 下一次决策直接收尾 (一道 "用自己的话讲" 批改 + 追问还要 2 次)
WRAP_UP_MARGIN = 3


@dataclass(frozen=True, kw_only=True)
class Learning(LearnModels):
    """一轮要用到的外部东西. 路由里组装真的 (app/modules/learn/rounds/router.py), 测试里换成假的.
    platform / factory / demo 和选 key 的两个方法来自 LearnModels (出卷、编程题共用)."""

    checkpointer: BaseCheckpointSaver[str]
    passages: Callable[[Database, str], PassageSource]  # (db, 谁在练) → 取原文
    # (网关, 记用量) → 出题批改器. 演示用户拿到的是演示版 (路由里决定), 这里不再判断
    tutor: Callable[[LLMGateway, UsageHook], Tutor]


def config(round_id: str) -> RunnableConfig:
    return {"configurable": {"thread_id": round_id}}


def build_graph(
    learning: Learning, db: Database, owner_id: str, tutor: Tutor, adaptive_round: bool = False
) -> Graph:
    if adaptive_round:
        return adaptive.build_adaptive_graph(
            source=learning.passages(db, owner_id),
            writer=tutor,
            grader=tutor,
            coach=tutor,
            checkpointer=learning.checkpointer,
        )
    return build_round_graph(
        source=learning.passages(db, owner_id),
        writer=tutor,
        grader=tutor,
        rest=RoundRest(db),
        checkpointer=learning.checkpointer,
    )


def is_adaptive(card: dict[str, Any]) -> bool:
    return card.get("mode") == "adaptive"


def max_calls(card: dict[str, Any]) -> int:
    return MAX_CALLS_ADAPTIVE if is_adaptive(card) else MAX_CALLS_PER_ROUND


def round_usage(
    db: Database, user_id: str, kb_id: str, lease: llm_access.Lease, round_id: str | None
) -> llm_access.UsageRecorder:
    """一轮练习的记账: 每次调模型记一条用量, 并给索引卡上这一轮的调用次数加一 (超过上限就停, 见 max_calls).
    round_id 是 None: 索引卡还没建 (开局出题时), 调用次数先只记在 recorder.calls 里."""

    async def count_call() -> None:
        if round_id is not None:
            await learn_rounds.count_call(db, round_id)

    return llm_access.UsageRecorder.for_lease(db, user_id, kb_id, lease, count_call)


async def round_lease(
    db: Database, learning: Learning, owner_id: str, card: dict[str, Any]
) -> llm_access.Lease:
    """一轮里开局之后的调用: 用开这一轮时选定的那一方的 key (不再扣额度)."""
    return await learning.lease_again(db, owner_id, card["llm_source"])


class Idle:
    """只读时的占位: 读状态不会执行任何节点, 真被调到说明代码写错了."""

    async def passages_for(self, scope: Any) -> Any:
        raise RuntimeError("read-only graph")

    async def write_batch(self, plan: Any, learner: str = "", avoid: Any = ()) -> Any:
        raise RuntimeError("read-only graph")

    async def grade_explanation(self, *args: Any) -> Any:
        raise RuntimeError("read-only graph")

    async def write_follow_up(self, *args: Any) -> Any:
        raise RuntimeError("read-only graph")

    async def decide(self, *args: Any) -> Any:
        raise RuntimeError("read-only graph")
