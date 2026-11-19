"""每次提问用谁的 key: 平台的免费额度, 还是用户自己的.

规则 (按顺序):
  1. 用户填了自己的 key, 并打开了 "总是用我的 key" → 用户的 key
  2. 今天的免费额度还有 (且全平台今天的总量没超) → 平台的 key, 扣一次
  3. 免费额度用完了, 但用户填了 key → 自动换成用户的 key, 不打断用户
  4. 都没有 → FreeTurnsExhaustedError (前端提示 "明天重置, 或者去填自己的 key")
     如果平台根本没配 key, 用户也没有 → LLMNotConfiguredError (部署问题)

额度按 "用户 + UTC 日期" 计, 不按会话: 按会话的话, 开一个新会话就绕过去了.

学习 (acquire_for_learning) 是同样的四条规则, 只是额度单独算,
按 "轮" 扣 (learn_free_rounds_per_day):
一轮要调好几次模型, 和提问共用的话学一轮就把提问用光了. 一轮里后面的调用 (批改, 追问) 不再扣,
用开这一轮时选定的那把 key 接着用 (lease_for_round).

什么时候退回扣掉的次数: 只有在拿到第一块内容之前失败时 (services/ask.py 的 start_answer).
回答已经开始输出, 中途才失败的不退: 用户已经拿到了一部分回答, 服务商也已经按 token 计费了.
"""

from collections.abc import AsyncGenerator, Awaitable, Callable, Sequence
from dataclasses import dataclass
from datetime import UTC, datetime, time, timedelta
from typing import cast

from app.config import get_settings
from app.crypto import decrypt
from app.db import Database
from app.errors import (
    FreeTurnsExhaustedError,
    LearnRoundsExhaustedError,
    LLMNotConfiguredError,
    LLMRequestError,
    UserLLMRejectedError,
)
from app.llm import (
    DEFAULT_OPTIONS,
    ChatMessage,
    Completion,
    GatewayFactory,
    GenerationOptions,
    LLMGateway,
    StreamEvent,
)
from app.llm.providers import ProviderId
from app.repositories import llm_usage as usage_repo
from app.repositories import quota as quota_repo
from app.repositories.llm_usage import Source
from app.repositories.user_settings import UserSettings


@dataclass(frozen=True)
class OwnKey:
    """用户存着的 key (已解密)."""

    provider: ProviderId
    model: str
    api_key: str
    key_last4: str
    updated_at: datetime


@dataclass(frozen=True)
class Lease:
    """这一次提问拿到的网关, 以及事后记账要用的信息."""

    gateway: LLMGateway
    source: Source
    provider: ProviderId
    model: str
    # 扣过的额度计数器: 请求在拿到第一块内容之前失败时, 按这些 key 退回
    charged: tuple[str, ...] = ()


def next_reset(now: datetime) -> datetime:
    """下一个 UTC 零点: 额度在这个时刻重置."""
    return datetime.combine(now.date() + timedelta(days=1), time.min, tzinfo=UTC)


def quota_key(user_id: str, now: datetime) -> str:
    return f"{user_id}:{now.date().isoformat()}"


def platform_key(now: datetime) -> str:
    return f"*:{now.date().isoformat()}"


def own_key(stored: UserSettings) -> tuple[OwnKey | None, bool]:
    """用户自己的 key (解密后) 和 "总是用我的 key" 开关.

    "用户有没有 key" 全项目只在这里判断: 提问, 设置页, 只换模型时沿用旧 key, 都调它.
    解不开的 key (主密钥换过了) 一律当作没存过 - 设置页就会提示重新填,
    而不是显示 "已保存, 总是用我的 key", 提问时却悄悄在扣免费额度.
    """
    llm = stored.llm
    key = decrypt(llm.api_key_enc) if llm else None
    own = (
        OwnKey(cast(ProviderId, llm.provider), llm.model, key, llm.key_last4, llm.updated_at)
        if llm and key
        else None
    )
    return own, stored.prefer_own_key and own is not None


def user_gateway(
    factory: GatewayFactory, provider: ProviderId, model: str, api_key: str
) -> LLMGateway:
    return _UserKeyGateway(factory(provider, model, api_key))


async def acquire(
    db: Database,
    platform: LLMGateway | None,
    factory: GatewayFactory,
    user_id: str,
    stored: UserSettings,
    now: datetime,
) -> Lease:
    own, prefer_own = own_key(stored)
    if own and prefer_own:
        return _user_lease(factory, own)

    if platform is not None:
        s = get_settings()
        charged = await _charge(
            db,
            quota_key(user_id, now),
            s.free_turns_per_day,
            platform_key(now),
            s.platform_daily_turn_cap,
            now,
        )
        if charged:
            s = get_settings()
            return Lease(platform, "platform", s.platform_provider, s.llm_model, charged)

    if own:
        return _user_lease(factory, own)
    if platform is None:
        raise LLMNotConfiguredError("Q&A is not configured on this server: no LLM API key")
    limit = get_settings().free_turns_per_day
    raise FreeTurnsExhaustedError(
        f"free turns used up for today ({limit} per day)",
        details={"limit": limit, "resets_at": next_reset(now).isoformat()},
    )


async def refund(db: Database, lease: Lease) -> None:
    for key in lease.charged:
        await quota_repo.refund(db, key)


async def acquire_for_learning(
    db: Database,
    platform: LLMGateway | None,
    factory: GatewayFactory,
    user_id: str,
    stored: UserSettings,
    now: datetime,
) -> Lease:
    """开一轮学习时选 key: 规则和 acquire 一样, 扣的是学习的额度 (一轮一次)."""
    own, prefer_own = own_key(stored)
    if own and prefer_own:
        return _user_lease(factory, own)

    s = get_settings()
    if platform is not None:
        day = now.date().isoformat()
        charged = await _charge(
            db,
            f"learn:{user_id}:{day}",
            s.learn_free_rounds_per_day,
            f"learn:*:{day}",
            s.platform_daily_learn_round_cap,
            now,
        )
        if charged:
            return Lease(platform, "platform", s.platform_provider, s.llm_model, charged)

    if own:
        return _user_lease(factory, own)
    if platform is None:
        raise LLMNotConfiguredError("learning is not configured on this server: no LLM API key")
    raise LearnRoundsExhaustedError(
        f"free learning rounds used up for today ({s.learn_free_rounds_per_day} per day)",
        details={"limit": s.learn_free_rounds_per_day, "resets_at": next_reset(now).isoformat()},
    )


def lease_for_round(
    source: Source, platform: LLMGateway | None, factory: GatewayFactory, stored: UserSettings
) -> Lease:
    """一轮里后面的调用 (批改, 追问): 用开这一轮时选定的那一方的 key, 不再扣额度.

    这一轮开始后用户删了自己的 key / 平台撤了 key: 说清楚, 而不是悄悄换成另一方 (可能扣对方的钱).
    """
    if source == "platform":
        if platform is None:
            raise LLMNotConfiguredError("learning is not configured on this server: no LLM API key")
        s = get_settings()
        return Lease(platform, "platform", s.platform_provider, s.llm_model)
    own, _ = own_key(stored)
    if own is None:
        raise LLMNotConfiguredError("the API key this round started with has been removed")
    return _user_lease(factory, own)


async def _charge(
    db: Database, mine: str, limit: int, everyone: str, cap: int | None, now: datetime
) -> tuple[str, ...]:
    """先扣用户自己的, 再扣全平台的; 全平台满了就把用户那次退回去.

    返回扣过的计数器 key (空 = 没扣成). 提问和学习各用各的 key 和上限.
    """
    expires = next_reset(now) + timedelta(days=1)
    if not await quota_repo.try_consume(db, mine, limit, expires):
        return ()
    if cap is None:
        return (mine,)
    if not await quota_repo.try_consume(db, everyone, cap, expires):
        await quota_repo.refund(db, mine)
        return ()
    return (mine, everyone)


def _user_lease(factory: GatewayFactory, own: OwnKey) -> Lease:
    gateway = user_gateway(factory, own.provider, own.model, own.api_key)
    return Lease(gateway, "user", own.provider, own.model)


class _UserKeyGateway:
    """包一层: 用户的 key 被服务商拒绝时, 换成 UserLLMRejectedError.

    同样是 "请求被拒", 平台的 key 被拒是我们的问题 (502);
    用户的 key 被拒是用户的配置问题, 前端要带他去设置页 - 所以错误码要分开.
    """

    def __init__(self, inner: LLMGateway) -> None:
        self._inner = inner

    async def stream(
        self,
        *,
        system: str,
        messages: Sequence[ChatMessage],
        options: GenerationOptions = DEFAULT_OPTIONS,
    ) -> AsyncGenerator[StreamEvent]:
        events = self._inner.stream(system=system, messages=messages, options=options)
        try:
            async for event in events:
                yield event
        except LLMRequestError as e:
            raise UserLLMRejectedError(f"your model provider rejected the request: {e}") from e
        finally:
            await events.aclose()


def platform_usage(db: Database, user_id: str, kb_id: str) -> Callable[[Completion], Awaitable[None]]:
    """平台模型的「后台小调用」(切节, 建议问题, 校对, 报告点评) 的记账: 不扣用户的免费次数,
    但每次照样记一条进 llm_usage (记在这个用户名下), 统计成本时才不会漏掉这些钱.
    """

    async def record(completion: Completion) -> None:
        await usage_repo.record(
            db,
            user_id=user_id,
            kb_id=kb_id,
            source="platform",
            provider=get_settings().platform_provider,
            completion=completion,
            now=datetime.now(UTC),
        )

    return record
