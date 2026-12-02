"""每次提问用谁的 key: 平台的免费额度, 还是用户自己的.

规则 (按顺序):
  1. 用户填了自己的 key, 并打开了 "总是用我的 key" → 用户的 key
  2. 今天的免费额度还有 (且全平台今天的总量没超) → 平台的 key, 扣一次
  3. 免费额度用完了, 但用户填了 key → 自动换成用户的 key, 不打断用户
  4. 都没有 → FreeTurnsExhaustedError (前端提示 "明天重置, 或者去填自己的 key")
     如果平台根本没配 key, 用户也没有 → LLMNotConfiguredError (部署问题)

平台模型的每日花费熔断 (platform_budget.py) 插在第 2 条前面: 全平台今天的预算用完了, 就当作免费额度没有了 -
填了 key 的走第 3 条 (换成自己的 key), 没填的报 PlatformBudgetExhaustedError (不是 "你的次数用完了").
已经开始的一轮练习 (lease_for_round) 不拦: 一轮有调用次数上限, 半路掐断比多花这一点更糟.

额度按 "用户 + UTC 日期" 计, 不按会话: 按会话的话, 开一个新会话就绕过去了.

学习 (acquire 传 purpose="learn") 是同样的四条规则, 只是额度单独算,
按 "轮" 扣 (learn_free_rounds_per_day):
一轮要调好几次模型, 和提问共用的话学一轮就把提问用光了. 一轮里后面的调用 (批改, 追问) 不再扣,
用开这一轮时选定的那把 key 接着用 (lease_for_round).

什么时候退回扣掉的次数: 只有在拿到第一块内容之前失败时 (ask/services/ask.py 的 start_answer).
回答已经开始输出, 中途才失败的不退: 用户已经拿到了一部分回答, 服务商也已经按 token 计费了.
"""

from collections.abc import AsyncGenerator, Awaitable, Callable, Sequence
from dataclasses import dataclass
from datetime import UTC, datetime, time, timedelta
from typing import Literal, cast

from app.core.config import get_settings
from app.core.crypto import decrypt
from app.core.db import Database
from app.core.errors import (
    FreeTurnsExhaustedError,
    LearnRoundsExhaustedError,
    LLMNotConfiguredError,
    LLMRequestError,
    PlatformBudgetExhaustedError,
    UserLLMRejectedError,
    quota_details,
)
from app.llm import (
    DEFAULT_OPTIONS,
    AgentMessage,
    ChatMessage,
    Completion,
    GatewayFactory,
    GenerationOptions,
    LLMGateway,
    StreamEvent,
    ToolSchema,
    ToolTurn,
)
from app.llm.providers import ProviderId
from app.llm.structured import UsageHook
from app.modules.settings.repositories import llm_usage as usage_repo
from app.modules.settings.repositories import quota as quota_repo
from app.modules.settings.repositories.llm_usage import Source
from app.modules.settings.repositories.user_settings import UserSettings
from app.modules.settings.services import platform_budget

Purpose = Literal["ask", "learn"]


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


def quota_key(user_id: str, now: datetime, purpose: Purpose = "ask") -> str:
    """今天这个用户的计数器 (user_id 传 "*" 就是全平台的). 提问和学习前缀不同, 各算各的."""
    return f"{_QUOTAS[purpose].prefix}{user_id}:{now.date().isoformat()}"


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


# 「这个人在手机 App 里登录过没有」由 auth 模块判断; auth 又要用 settings, 所以由入口 (main.py) 交过来, 不在这里 import.
# 没交过来 (单独测这个文件时) 一律当作 App 用户
AppUserCheck = Callable[[Database, str], Awaitable[bool]]
_is_app_user: AppUserCheck | None = None


def use_app_user_check(check: AppUserCheck) -> None:
    global _is_app_user
    _is_app_user = check


async def free_turn_limit(db: Database, user_id: str) -> tuple[int, int | None]:
    """这个人今天能有几次免费问答; 第二个值: 在手机 App 里登录过以后能有几次 (已经是 App 用户时是 None).

    在 App 里登录过 (= 买过 App) 的人 6 次, 只用网页 / 桌面端的 3 次 (config 的两个数).
    开发环境的 e2e 测试用户当作 App 用户 (和 Learn 的那道门一样).
    """
    s = get_settings()
    if s.free_turns_per_day_web >= s.free_turns_per_day:
        return s.free_turns_per_day, None
    if _is_app_user is None or s.is_demo_user(user_id) or await _is_app_user(db, user_id):
        return s.free_turns_per_day, None
    return s.free_turns_per_day_web, s.free_turns_per_day


@dataclass(frozen=True)
class _Quota:
    """一种免费额度: 计数器 key 的前缀, 每人每天几次, 全平台每天的上限, 用完了报什么错.

    per_user: (这个人今天几次, 在 App 里登录后能有几次 / None). 问答按是不是 App 用户分, 学习不分.
    """

    prefix: str
    what: str  # 写进错误信息: 哪种功能没配 / 用完了
    per_user: Callable[[Database, str], Awaitable[tuple[int, int | None]]]
    platform_cap: Callable[[], int | None]
    exhausted: type[FreeTurnsExhaustedError] | type[LearnRoundsExhaustedError]


async def _learn_limit(db: Database, user_id: str) -> tuple[int, int | None]:
    return get_settings().learn_free_rounds_per_day, None


# 提问按 "次" 扣, 学习按 "轮" 扣, 各算各的 (计数器 key 不同):
# 一轮要调好几次模型, 共用的话学一轮就把提问用光了.
# 上限每次现读设置 (测试里会改)
_QUOTAS: dict[Purpose, _Quota] = {
    "ask": _Quota(
        "",
        "Q&A",
        free_turn_limit,
        lambda: get_settings().platform_daily_turn_cap,
        FreeTurnsExhaustedError,
    ),
    "learn": _Quota(
        "learn:",
        "learning",
        _learn_limit,
        lambda: get_settings().platform_daily_learn_round_cap,
        LearnRoundsExhaustedError,
    ),
}


async def acquire(
    db: Database,
    platform: LLMGateway | None,
    factory: GatewayFactory,
    user_id: str,
    stored: UserSettings,
    now: datetime,
    purpose: Purpose = "ask",
) -> Lease:
    """按开头的四条规则选 key. purpose 决定扣哪种额度: 提问一次扣一次, 学习开一轮扣一次."""
    own, prefer_own = own_key(stored)
    if own and prefer_own:
        return _user_lease(factory, own)

    quota = _QUOTAS[purpose]
    limit, app_limit = await quota.per_user(db, user_id)
    # 熔断在扣次数之前查: 预算没了, 不该先扣掉用户的一次免费额度
    budget_left = platform is not None and await platform_budget.left(db, now)
    if platform is not None and budget_left:
        charged = await _charge(
            db,
            quota_key(user_id, now, purpose),
            limit,
            quota_key("*", now, purpose),
            quota.platform_cap(),
            now,
        )
        if charged:
            return _platform_lease(platform, charged)

    if own:
        return _user_lease(factory, own)
    if platform is None:
        raise LLMNotConfiguredError(
            f"{quota.what} is not configured on this server: no LLM API key"
        )
    if not budget_left:
        raise PlatformBudgetExhaustedError(
            "the platform model's daily budget is used up; free answers resume at 00:00 UTC",
            details={"resets_at": next_reset(now).isoformat()},
        )
    # app_limit: 只用网页的人用完了 3 次 → 前端说清楚「在 App 里登录一次就是每天 6 次」, 不只说「用完了」
    extra: dict[str, object] = {"app_limit": app_limit} if app_limit is not None else {}
    details = quota_details(purpose, limit=limit, used=limit, resets_at=next_reset(now), **extra)
    raise quota.exhausted(f"free {quota.what} quota used up for today ({limit} per day)", details=details)


async def refund(db: Database, lease: Lease) -> None:
    for key in lease.charged:
        await quota_repo.refund(db, key)


def lease_for_round(
    source: Source, platform: LLMGateway | None, factory: GatewayFactory, stored: UserSettings
) -> Lease:
    """一轮里后面的调用 (批改, 追问): 用开这一轮时选定的那一方的 key, 不再扣额度.

    这一轮开始后用户删了自己的 key / 平台撤了 key: 说清楚, 而不是悄悄换成另一方 (可能扣对方的钱).
    """
    if source == "platform":
        if platform is None:
            raise LLMNotConfiguredError("learning is not configured on this server: no LLM API key")
        return _platform_lease(platform)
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


def _platform_lease(platform: LLMGateway, charged: tuple[str, ...] = ()) -> Lease:
    s = get_settings()
    return Lease(platform, "platform", s.platform_provider, s.llm_model, charged)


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

    async def tool_turn(
        self,
        *,
        system: str,
        messages: Sequence[AgentMessage],
        tools: Sequence[ToolSchema],
        max_tokens: int,
    ) -> ToolTurn:
        try:
            return await self._inner.tool_turn(
                system=system, messages=messages, tools=tools, max_tokens=max_tokens
            )
        except LLMRequestError as e:
            raise UserLLMRejectedError(f"your model provider rejected the request: {e}") from e


async def record_usage(
    db: Database,
    *,
    user_id: str,
    kb_id: str,
    source: Source,
    provider: str,
    completion: Completion,
    now: datetime,
) -> str:
    """记一条用量 (llm_usage); 用的是平台的 key 时, 同时计进今天的平台花费 (熔断按它判断).

    所有记用量的地方都走这里 (UsageRecorder, 问答结束时的那一笔), 平台花了多少才不会漏算.
    返回这条用量的 id.
    """
    usage_id = await usage_repo.record(
        db,
        user_id=user_id,
        kb_id=kb_id,
        source=source,
        provider=provider,
        completion=completion,
        now=now,
    )
    if source == "platform":
        await platform_budget.add(db, completion.input_tokens + completion.output_tokens, now)
    return usage_id


class UsageRecorder:
    """每调一次模型: 记一条用量进 llm_usage (问答、练习、出卷、后台小调用都记在同一个集合, 统计真实成本),
    再数一下一共调了几次 (calls).

    用法: 当作 UsageHook 传给 ask_json / 网关包装 (它们每拿到一次 Completion 就 await recorder(completion)).
    calls 的用处: 出错时判断「还没调过模型」(配置问题, 退回扣掉的次数) 还是「已经花了钱」(不退).
    after_each: 记完之后再做的事, 比如练习的一轮要给索引卡上的调用次数加一 (超过上限就停).

    以前问答、练习、出卷、编程题各写了一份几乎一样的类, 只差在有没有 calls / after_each, 所以收成这一个.
    """

    def __init__(
        self,
        db: Database,
        user_id: str,
        kb_id: str,
        source: Source,
        provider: ProviderId,
        after_each: Callable[[], Awaitable[None]] | None = None,
    ) -> None:
        self.calls = 0
        self._db = db
        self._user_id = user_id
        self._kb_id = kb_id
        self._source: Source = source
        self._provider: ProviderId = provider
        self._after_each = after_each

    @classmethod
    def for_lease(
        cls,
        db: Database,
        user_id: str,
        kb_id: str,
        lease: Lease,
        after_each: Callable[[], Awaitable[None]] | None = None,
    ) -> "UsageRecorder":
        """用这次拿到的 key 记账 (平台的还是用户自己的, 哪家服务商, 都从 lease 上取)."""
        return cls(db, user_id, kb_id, lease.source, lease.provider, after_each)

    async def __call__(self, completion: Completion) -> None:
        self.calls += 1
        await record_usage(
            self._db,
            user_id=self._user_id,
            kb_id=self._kb_id,
            source=self._source,
            provider=self._provider,
            completion=completion,
            now=datetime.now(UTC),
        )
        if self._after_each is not None:
            await self._after_each()


def platform_usage(db: Database, user_id: str, kb_id: str) -> UsageHook:
    """平台模型的「后台小调用」(切节, 建议问题, 校对, 报告点评) 的记账: 不扣用户的免费次数,
    但每次照样记一条进 llm_usage (记在这个用户名下), 统计成本时才不会漏掉这些钱.
    """
    return UsageRecorder(db, user_id, kb_id, "platform", get_settings().platform_provider)
