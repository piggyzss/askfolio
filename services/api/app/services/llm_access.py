"""每次提问用谁的 key: 平台的免费额度, 还是用户自己的.

规则 (按顺序):
  1. 用户填了自己的 key, 并打开了 "总是用我的 key" → 用户的 key
  2. 今天的免费额度还有 (且全平台今天的总量没超) → 平台的 key, 扣一次
  3. 免费额度用完了, 但用户填了 key → 自动换成用户的 key, 不打断用户
  4. 都没有 → FreeTurnsExhaustedError (前端提示 "明天重置, 或者去填自己的 key")
     如果平台根本没配 key, 用户也没有 → LLMNotConfiguredError (部署问题)

额度按 "用户 + UTC 日期" 计, 不按会话: 按会话的话, 开一个新会话就绕过去了.

什么时候退回扣掉的次数: 只有在拿到第一块内容之前失败时 (services/ask.py 的 start_answer).
回答已经开始输出, 中途才失败的不退: 用户已经拿到了一部分回答, 服务商也已经按 token 计费了.
"""

from collections.abc import AsyncGenerator, Sequence
from dataclasses import dataclass
from datetime import UTC, datetime, time, timedelta

from app.config import get_settings
from app.crypto import decrypt
from app.db import Database
from app.errors import (
    FreeTurnsExhaustedError,
    LLMNotConfiguredError,
    LLMRequestError,
    UserLLMRejectedError,
)
from app.llm import (
    DEFAULT_OPTIONS,
    ChatMessage,
    GatewayFactory,
    GenerationOptions,
    LLMGateway,
    StreamEvent,
)
from app.llm.providers import ProviderId
from app.repositories import quota as quota_repo
from app.repositories import user_settings as settings_repo
from app.repositories.llm_usage import Source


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


async def own_key(db: Database, user_id: str) -> tuple[OwnKey | None, bool]:
    """用户自己的 key (解密后) 和 "总是用我的 key" 开关.

    "用户有没有 key" 全项目只在这里判断: 提问, 设置页, 只换模型时沿用旧 key, 都调它.
    解不开的 key (主密钥换过了) 一律当作没存过 - 设置页就会提示重新填,
    而不是显示 "已保存, 总是用我的 key", 提问时却悄悄在扣免费额度.
    """
    doc = await settings_repo.get(db, user_id) or {}
    llm = doc.get("llm")
    key = decrypt(llm["api_key_enc"]) if llm else None
    own = (
        OwnKey(llm["provider"], llm["model"], key, llm["key_last4"], llm["updated_at"])
        if llm and key
        else None
    )
    return own, bool(doc.get("prefer_own_key")) and own is not None


def user_gateway(
    factory: GatewayFactory, provider: ProviderId, model: str, api_key: str
) -> LLMGateway:
    return _UserKeyGateway(factory(provider, model, api_key))


async def acquire(
    db: Database,
    platform: LLMGateway | None,
    factory: GatewayFactory,
    user_id: str,
    now: datetime,
) -> Lease:
    own, prefer_own = await own_key(db, user_id)
    if own and prefer_own:
        return _user_lease(factory, own)

    if platform is not None:
        charged = await _charge_free_turn(db, user_id, now)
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


async def _charge_free_turn(db: Database, user_id: str, now: datetime) -> tuple[str, ...]:
    """先扣用户自己的, 再扣全平台的; 全平台满了就把用户那次退回去.

    返回扣过的计数器 key (空 = 没扣成).
    """
    s = get_settings()
    expires = next_reset(now) + timedelta(days=1)
    mine = quota_key(user_id, now)
    if not await quota_repo.try_consume(db, mine, s.free_turns_per_day, expires):
        return ()
    if s.platform_daily_turn_cap is None:
        return (mine,)
    everyone = platform_key(now)
    if not await quota_repo.try_consume(db, everyone, s.platform_daily_turn_cap, expires):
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
