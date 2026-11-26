"""一轮练习的装配: 要用到的外部东西 (Learning), 建图, 用谁的 key, 记用量, 调用次数上限.

开一轮 / 交答案 (round.py) 和后台准备下一步 (prepare.py) 都从这里拿.
"""

from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any, cast

from langchain_core.runnables import RunnableConfig
from langgraph.checkpoint.base import BaseCheckpointSaver
from langgraph.graph.state import CompiledStateGraph

from app.core.config import get_settings
from app.core.db import Database
from app.llm import Completion, GatewayFactory, LLMGateway
from app.llm.structured import UsageHook
from app.modules.learn.graph import adaptive
from app.modules.learn.graph.graph import build_round_graph
from app.modules.learn.graph.ports import PassageSource, Tutor
from app.modules.learn.graph.state import RoundState
from app.modules.learn.repositories import rounds as learn_rounds
from app.modules.settings import api as llm_access

Graph = CompiledStateGraph[RoundState]

# 一轮最多调几次模型: 出题 1 次 + 10 道题各 (批改 2 次 + 追问 1 次) = 31, 留一些给出错重试
MAX_CALLS_PER_ROUND = 40
# 自适应的一轮: 每题决策出题 1 次 + 批改追问最多 2 次, 15 道约 45 次
MAX_CALLS_ADAPTIVE = 50
# 离上限还剩这么多次时, 下一次决策直接收尾 (一道 "用自己的话讲" 批改 + 追问还要 2 次)
WRAP_UP_MARGIN = 3


@dataclass(frozen=True)
class Learning:
    """一轮要用到的外部东西. 路由里组装真的 (app/modules/learn/router.py), 测试里换成假的."""

    checkpointer: BaseCheckpointSaver[str]
    platform: LLMGateway | None  # 平台的模型 (没配 key 时是 None)
    factory: GatewayFactory  # 用用户自己的 key 建网关
    passages: Callable[[Database, str], PassageSource]  # (db, 谁在练) → 取原文
    tutor: Callable[[LLMGateway, UsageHook], Tutor]
    # 演示模式 (只给开发环境的 e2e 测试用户, 见 app/modules/learn/graph/demo.py): 不调模型, 不扣额度
    demo: bool = False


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
        checkpointer=learning.checkpointer,
    )


def is_adaptive(card: dict[str, Any]) -> bool:
    return card.get("mode") == "adaptive"


def max_calls(card: dict[str, Any]) -> int:
    return MAX_CALLS_ADAPTIVE if is_adaptive(card) else MAX_CALLS_PER_ROUND


class Usage:
    """每次调模型: 记一条用量 (和问答记在同一个集合, 统计真实成本), 数一下这一轮调了几次."""

    def __init__(
        self, db: Database, user_id: str, kb_id: str, lease: llm_access.Lease, round_id: str | None
    ) -> None:
        self.calls = 0
        self._db = db
        self._user_id = user_id
        self._kb_id = kb_id
        self._lease = lease
        self._round_id = round_id

    async def __call__(self, completion: Completion) -> None:
        self.calls += 1
        await llm_access.record_usage(
            self._db,
            user_id=self._user_id,
            kb_id=self._kb_id,
            source=self._lease.source,
            provider=self._lease.provider,
            completion=completion,
            now=datetime.now(UTC),
        )
        if self._round_id is not None:
            await learn_rounds.count_call(self._db, self._round_id)


async def round_lease(
    db: Database, learning: Learning, owner_id: str, card: dict[str, Any]
) -> llm_access.Lease:
    """一轮里开局之后的调用: 用开这一轮时选定的那一方的 key (不再扣额度)."""
    if learning.demo:
        return demo_lease(learning)
    stored = await llm_access.get_user_settings(db, owner_id)
    return llm_access.lease_for_round(
        card["llm_source"], learning.platform, learning.factory, stored
    )


def demo_lease(learning: Learning) -> llm_access.Lease:
    """演示模式: 出题批改不调模型, 不扣额度, 也不记用量 (假的网关不会被调用)."""
    s = get_settings()
    return llm_access.Lease(
        cast(LLMGateway, learning.platform), "platform", s.platform_provider, "demo"
    )


class Idle:
    """只读时的占位: 读状态不会执行任何节点, 真被调到说明代码写错了."""

    async def passages_for(self, scope: Any) -> Any:
        raise RuntimeError("read-only graph")

    async def write_batch(self, plan: Any) -> Any:
        raise RuntimeError("read-only graph")

    async def grade_explanation(self, *args: Any) -> Any:
        raise RuntimeError("read-only graph")

    async def write_follow_up(self, *args: Any) -> Any:
        raise RuntimeError("read-only graph")

    async def decide(self, *args: Any) -> Any:
        raise RuntimeError("read-only graph")
