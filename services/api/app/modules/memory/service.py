"""学习者记忆: 后台整理 (写) 和按需取回 (读). 设计见 docs/ideas/agent/learner-agent.md 第 2 项.

    写: 不在回答、作答的热路径上 (不拖慢它们). 后台隔一段时间整理一次 (run_forever, main.py 里启动),
        或者用户在设置页点「现在整理」:
          这个人上次整理之后的作答 + 提问  ─┐
          已有的记忆                       ─┴─ 一次模型调用 ─▶ 新增 / 修改 / 删除 ─▶ 校验后写库
    读: 问答写回答前、自适应辅导决定下一步前, 取这个知识库的和全局的记忆 (最多 MAX_IN_PROMPT 条),
        放进提示词; 用到的记下 last_used_at.

为什么一次调用同时决定增删改: 模型同时看到新的动静和旧的记忆, 才能判断「重复了要合并」「这个薄弱点已经练好了」.
为什么记忆少时全部放进提示词、不检索: 几十条以内放进去也就几百 token, 检索反而可能漏掉; 多了以后再改成检索.
"""

import asyncio
import contextlib
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from app.core import tracing
from app.core.config import get_settings
from app.core.db import Database, MongoDoc
from app.core.errors import DomainError
from app.core.logs import LogEvent, log_event
from app.llm import LLMGateway
from app.llm.structured import ask_json
from app.modules.knowledge_bases.api import list_owned
from app.modules.memory import prompts
from app.modules.memory import repository as repo
from app.modules.memory.schemas import Memory, MemoryKind
from app.modules.settings import api as llm_access

MAX_MEMORIES = 60  # 每人最多这么多条: 满了不再新增 (先让旧的被合并或删掉)
MAX_IN_PROMPT = 12  # 一次放进提示词的上限
STALE_AFTER = timedelta(days=60)  # 这么久没被用到的不再放进提示词 (还在列表里, 用户可以删)
FIRST_LOOKBACK = timedelta(days=14)  # 第一次整理往回看多久
MIN_INTERVAL = timedelta(minutes=1)  # 两次整理至少隔这么久 (「现在整理」连点不重复花钱)
KINDS: tuple[MemoryKind, ...] = ("weak_point", "preference", "goal")


# ----------------------------------------------------------------------------- 整理要读的动静

# 作答归 learn, 提问归 ask, 而它们又要取记忆放进提示词 (调 memory 的 api).
# memory 再 import 它们就成了循环, 所以反过来: 由接线层 (main.py) 把读的函数登记进来.
Since = Callable[[Database, str, datetime], Awaitable[list[MongoDoc]]]
OwnersSince = Callable[[Database, datetime], Awaitable[list[str]]]


@dataclass(frozen=True)
class Activity:
    answers_since: Since
    questions_since: Since
    answer_owners_since: OwnersSince
    question_owners_since: OwnersSince


_activity_source: Activity | None = None


def use_activity(source: Activity) -> None:
    global _activity_source
    _activity_source = source


def _source() -> Activity:
    if _activity_source is None:
        raise RuntimeError("memory: activity source not registered (main.py calls use_activity)")
    return _activity_source


# ----------------------------------------------------------------------------- 读


async def for_prompt(db: Database, owner_id: str, kb_id: str) -> list[str]:
    """放进提示词的记忆 (一条一行). 关了记忆 → 空; 太久没用到的不放. 用到的记下时间."""
    if not (await repo.get_settings(db, owner_id)).enabled:
        return []
    now = datetime.now(UTC)
    fresh = [
        m
        for m in await repo.list_for(db, owner_id, kb_id)
        if (m.last_used_at or m.updated_at) > now - STALE_AFTER
    ][:MAX_IN_PROMPT]
    await repo.mark_used(db, [m.id for m in fresh], now)
    return [f"({m.kind.replace('_', ' ')}) {m.text}" for m in fresh]


# ----------------------------------------------------------------------------- 写: 整理


async def _activity(db: Database, owner_id: str, after: datetime) -> tuple[str, set[str]]:
    """这个人 after 之后的动静, 按知识库分组写成给模型看的文字; 第二个返回值是出现过的知识库 id."""
    source = _source()
    answers = await source.answers_since(db, owner_id, after)
    questions = await source.questions_since(db, owner_id, after)
    if not answers and not questions:
        return "", set()
    names = {kb.id: kb.name for kb in await list_owned(db, owner_id)}
    kb_ids = {r["kb_id"] for r in answers} | {r["kb_id"] for r in questions}
    blocks = []
    for kb_id in sorted(kb_ids):
        lines = [f'Knowledge base kb_id="{kb_id}" ({names.get(kb_id, "shared with them")}):']
        for a in reversed([a for a in answers if a["kb_id"] == kb_id]):
            verdict = "right" if a.get("right") else "WRONG"
            lines.append(
                f"- practice [{a.get('kind', '?')}] {verdict}: {a.get('prompt', '')[:200]}"
            )
        for q in reversed([q for q in questions if q["kb_id"] == kb_id]):
            lines.append(f"- asked: {q['question'][:200]}")
        blocks.append("\n".join(lines))
    return "\n\n".join(blocks), kb_ids


def _notes(memories: list[Memory]) -> str:
    return "\n".join(
        f'- id="{m.id}" kind={m.kind} kb_id={m.kb_id or "null"}: {m.text}' for m in memories
    )


@tracing.traced("memory.consolidate")
async def consolidate(
    db: Database, gateway: LLMGateway, owner_id: str, now: datetime | None = None
) -> bool:
    """整理一个人的记忆. 没有新动静、关了记忆、两次太近: 不调模型. 返回有没有调模型.

    模型的每一项操作都先校验: 种类不对、知识库不是这次出现过的、id 不是这个人的、太长 → 跳过这一项.
    模型出错 (忙、输出不是 JSON) → 这次什么都不改, 也不推进「整理到哪」, 下次连同这次的动静一起整理.
    """
    now = now or datetime.now(UTC)
    settings = await repo.get_settings(db, owner_id)
    if not settings.enabled:
        return False
    last = settings.last_consolidated_at
    if last is not None and now - last.replace(tzinfo=last.tzinfo or UTC) < MIN_INTERVAL:
        return False
    after = last or now - FIRST_LOOKBACK
    activity, kb_ids = await _activity(db, owner_id, after)
    if not activity:
        await repo.set_consolidated(db, owner_id, now)
        return False

    existing = await repo.list_for(db, owner_id)
    usage = llm_access.platform_usage(db, owner_id, next(iter(sorted(kb_ids)), ""))
    try:
        data = await ask_json(
            gateway,
            usage,
            prompts.SYSTEM,
            prompts.message(activity, _notes(existing)),
            1200,
            step="memory",
        )
    except DomainError as e:
        log_event(LogEvent.MEMORY_CONSOLIDATE_FAILED, user=owner_id, error=str(e))
        return True
    await _apply(db, owner_id, data, {m.id for m in existing}, kb_ids, len(existing), now)
    await repo.set_consolidated(db, owner_id, now)
    return True


def _text(item: object) -> str:
    text = str(item.get("text") or "").strip() if isinstance(item, dict) else ""
    return text if 0 < len(text) <= 200 else ""


async def _apply(
    db: Database,
    owner_id: str,
    data: object,
    known: set[str],
    kb_ids: set[str],
    count: int,
    now: datetime,
) -> None:
    if not isinstance(data, dict):
        return
    for item in data.get("delete") or []:
        if isinstance(item, dict) and str(item.get("id")) in known:
            await repo.delete(db, owner_id, str(item["id"]))
            count -= 1
    for item in data.get("update") or []:
        text = _text(item)
        if text and isinstance(item, dict) and str(item.get("id")) in known:
            await repo.update_text(db, owner_id, str(item["id"]), text, now)
    for item in data.get("add") or []:
        text = _text(item)
        if not text or not isinstance(item, dict) or item.get("kind") not in KINDS:
            continue
        kb_id = item.get("kb_id")
        if kb_id is not None and kb_id not in kb_ids:
            continue  # 只能记这次出现过的知识库 (模型编出来的 id 不要)
        if count >= MAX_MEMORIES:
            break
        await repo.insert(db, owner_id, str(item["kind"]), text, kb_id, now)
        count += 1


async def consolidate_due(db: Database, gateway: LLMGateway, now: datetime | None = None) -> int:
    """后台的一次: 找出上一轮之后有新动静的人, 逐个整理. 返回调了几次模型."""
    now = now or datetime.now(UTC)
    window = now - timedelta(minutes=get_settings().memory_consolidate_minutes * 2 or 60)
    source = _source()
    owners = set(await source.answer_owners_since(db, window)) | set(
        await source.question_owners_since(db, window)
    )
    calls = 0
    for owner_id in sorted(owners):
        try:
            calls += await consolidate(db, gateway, owner_id, now)
        except Exception:  # 一个人出问题不挡住别人
            log_event(LogEvent.MEMORY_CONSOLIDATE_FAILED, exc_info=True, user=owner_id)
    return calls


async def run_forever(db: Database, gateway: LLMGateway, minutes: int) -> None:
    """main.py 的 lifespan 里启动: 每隔 minutes 分钟整理一次. 第 3 项的后台 Agent 会接管它."""
    while True:
        await asyncio.sleep(minutes * 60)
        with contextlib.suppress(Exception):
            await consolidate_due(db, gateway)


# ----------------------------------------------------------------------------- 设置页


async def list_memories(db: Database, owner_id: str) -> list[Memory]:
    return await repo.list_for(db, owner_id)


async def edit(db: Database, owner_id: str, memory_id: str, text: str) -> None:
    await repo.update_text(db, owner_id, memory_id, text.strip(), datetime.now(UTC))


async def forget(db: Database, owner_id: str, memory_id: str) -> None:
    await repo.delete(db, owner_id, memory_id)


async def forget_all(db: Database, owner_id: str) -> None:
    await repo.delete_all(db, owner_id)
