"""把学习的一轮按存档一步一步打印出来 (开发用, 只读): 排查 "这题批错了" "怎么跳到这一步了".

运行: cd services/api && uv run python -m scripts.learn_replay <一轮的 id> [--full]

一轮的图每走完一个节点, 存档器 (app/modules/learn/graph/checkpoint.py) 存一份完整状态.
LangGraph 的 aget_state_history 按时间倒序取出这些存档 ("时间旅行"); 这里正过来, 每一步打印:
  第几步, 这一步写了哪些字段, 下一个要执行的节点, 几个关键字段 (第几题, 作答, 批改).
--full 把每一步写进的字段完整打印出来 (题目、讲解都在里面, 很长).

只读: 不改存档. 想 "从某一步换一个批改结果重跑", LangGraph 支持用那一步的 config 调 aupdate_state
再 ainvoke (从那一步分出一条新的历史), 但会改到用户的这一轮, 只在本地复制的数据上做.

存档里有用户的作答原文: 只连开发库 (ASKFOLIO_ENVIRONMENT=development 才肯跑),
打印出来的内容不要贴到外面.
"""

import argparse
import asyncio
import json
from typing import Any

from app.core.config import get_settings
from app.modules.learn.graph import checkpoint
from app.modules.learn.graph.adaptive import build_adaptive_graph
from app.modules.learn.graph.graph import build_round_graph
from app.modules.learn.rounds.services.setup import Idle, config

# 每一步打印的关键字段 (都是 RoundState 里的)
KEY_FIELDS = ("index", "answer", "verdict", "missing", "followed_up", "action", "note")


def _short(value: Any, width: int = 60) -> str:
    text = json.dumps(value, ensure_ascii=False, default=str)
    return text if len(text) <= width else text[: width - 1] + "…"


def _changed(before: dict[str, Any], after: dict[str, Any]) -> list[str]:
    return [k for k in after if before.get(k) != after.get(k)]


async def replay(round_id: str, full: bool) -> None:
    s = get_settings()
    if s.environment != "development":
        raise SystemExit("只在开发环境跑 (存档里有用户的作答原文)")
    await checkpoint.connect(s.mongo_url, s.db_name)
    try:
        saver = checkpoint.get_checkpointer()
        # 只读不执行节点: 出题批改用碰到就报错的占位.
        # 两张图的存档格式一样: 先按固定的一轮读, 读到 mode 是 adaptive 再换成自适应的图
        idle = Idle()
        graph = build_round_graph(source=idle, writer=idle, grader=idle, checkpointer=saver)
        history = [h async for h in graph.aget_state_history(config(round_id))]
        if history and history[0].values.get("mode") == "adaptive":
            graph = build_adaptive_graph(
                source=idle, writer=idle, grader=idle, coach=idle, checkpointer=saver
            )
            history = [h async for h in graph.aget_state_history(config(round_id))]
        if not history:
            raise SystemExit(f"没有这一轮的存档: {round_id} (过期了, 或者 id 不对)")

        before: dict[str, Any] = {}
        for snap in reversed(history):  # aget_state_history 是新的在前
            values: dict[str, Any] = dict(snap.values)
            step = snap.metadata.get("step") if snap.metadata else None
            changed = _changed(before, values)
            keys = ", ".join(f"{k}={_short(values.get(k), 40)}" for k in KEY_FIELDS if k in changed)
            print(f"step {step:>3}  next={list(snap.next)}  changed={changed}")
            if keys:
                print(f"           {keys}")
            if full:
                for k in changed:
                    dumped = json.dumps(values.get(k), ensure_ascii=False, default=str)
                    print(f"           {k}: {dumped}")
            before = values
    finally:
        await checkpoint.disconnect()


def main() -> None:
    ap = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    ap.add_argument("round_id")
    ap.add_argument("--full", action="store_true", help="把每一步写进的字段完整打印出来")
    args = ap.parse_args()
    asyncio.run(replay(args.round_id, args.full))


if __name__ == "__main__":
    main()
