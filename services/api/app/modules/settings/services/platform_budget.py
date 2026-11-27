"""平台模型的每日花费熔断: 所有人加起来, 今天用平台的 key 花的 token 到了预算, 免费的部分就停下.

为什么按 token 而不是按美元: llm_usage 每条都有输入 / 输出 token, 但单价表 (app/llm/pricing.py)
只收了少数模型, 平台换个模型就估不出钱了; token 永远有. 预算怎么从美元折成 token 见 config 里的说明.

怎么数 (多个实例也对):
  每记一条平台的用量, 就给 quota 集合里当天的一个计数器加上这次的 token 数
      { _id: "platform-tokens:2026-11-27", count: 12345678, warned: true, tripped: true }
  - 加是原子的 ($inc), 几个实例同时加不会丢
  - 查 "还有没有预算" 是按 _id 读一个文档, 走主键, 一毫秒左右; 不用每次去 llm_usage 里汇总当天的几万条.
    所以不需要再加进程内缓存: 选 key 时本来就要写两次额度计数器, 多读一次主键的代价可以忽略,
    而缓存会让几个实例对 "停没停" 的判断差几秒、各多放一些出去
  - 计数器在记账时更新, 也就是一次调用结束以后: 正在写的回答不会被半路掐断, 越线以后新开的才拒绝.
    所以实际花费会比预算多一点 (越线那一刻正在进行的那些), 量级是几次回答

报警一天只报一次: 越线的那次记账在计数器上打个标记 (quota.mark_once), 只有打上标记的那个实例记日志.
"""

from datetime import UTC, date, datetime, time, timedelta

from app.core.config import get_settings
from app.core.db import Database
from app.core.errors import PlatformBudgetExhaustedError
from app.core.logs import LogEvent, log_event
from app.modules.settings.repositories import quota as quota_repo


def _key(day: date) -> str:
    return f"platform-tokens:{day.isoformat()}"


def _next_reset(now: datetime) -> datetime:
    return datetime.combine(now.date() + timedelta(days=1), time.min, tzinfo=UTC)


async def add(db: Database, tokens: int, now: datetime) -> None:
    """记一次平台模型的用量. 越过警告线 / 预算时各报一次."""
    if tokens <= 0:
        return
    key = _key(now.date())
    total = await quota_repo.add(db, key, tokens, _next_reset(now) + timedelta(days=1))
    settings = get_settings()
    budget = settings.platform_daily_token_budget
    if budget is None:
        return
    if total >= budget * settings.platform_budget_warn_ratio and await quota_repo.mark_once(
        db, key, "warned"
    ):
        log_event(LogEvent.PLATFORM_BUDGET_WARNING, tokens=total, budget=budget)
    if total >= budget and await quota_repo.mark_once(db, key, "tripped"):
        log_event(LogEvent.PLATFORM_BUDGET_TRIPPED, tokens=total, budget=budget)


async def left(db: Database, now: datetime | None = None) -> bool:
    """今天平台的预算还有没有 (没设预算 = 一直有)."""
    budget = get_settings().platform_daily_token_budget
    if budget is None:
        return True
    now = now or datetime.now(UTC)
    return await quota_repo.used(db, _key(now.date())) < budget


async def ensure(db: Database, now: datetime | None = None) -> None:
    """没有预算了就抛 PlatformBudgetExhaustedError (429, 过了 UTC 零点再试)."""
    now = now or datetime.now(UTC)
    if not await left(db, now):
        raise PlatformBudgetExhaustedError(
            "the platform model's daily budget is used up; free answers resume at 00:00 UTC",
            details={"resets_at": _next_reset(now).isoformat()},
        )
