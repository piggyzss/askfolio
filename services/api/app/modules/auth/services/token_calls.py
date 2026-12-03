"""MCP 工具调用的限流、星星和用量 (docs/ideas/agent/mcp.md 九.1 / 九.5 / 十一).

每次真正的工具调用 (不是握手、不是「有哪些工具」) 先过几道闸, 都过了才放行, 然后记一笔用量:

    这个令牌这一分钟    mcp_calls_per_minute_per_token (默认 30)   防客户端的模型陷进循环狂调
    这个令牌今天        mcp_calls_per_day_per_token    (默认 500)  防令牌泄露后被人一直刷
    总量 (二选一, 看星星开没开):
      星星关着  这个人今天    mcp_calls_per_day_per_user (默认 1000) 所有令牌加起来 (多生成几个令牌绕不过去)
      星星开着  花星星        每人每天每 mcp_calls_per_star (默认 10) 次花 1 颗, 预先扣:
                              今天第 1 次扣 1 颗管第 1–10 次, 第 11 次再扣 1 颗管 11–20 次 …
                              星星和问答、练习、拍照是同一个余额 (先花每天送的, 再花不过期的)

计数器用设置模块的 try_consume_quota: 「检查还有没有 + 扣一次」是 MongoDB 上的一个原子操作,
开几个实例也不会超 (原理见 settings/repositories/quota.py).
分钟按 UTC 的整分钟分桶 (12:03:00–12:03:59 一个桶), 不是「最近 60 秒」的滑动窗口:
简单; 代价是跨分钟边界的两秒里最多放过 2 × 30 次, 能接受.

「今天第几次」用 add_quota (原子地加 1, 返回加完的数): 并发的两次调用拿到的号码不会重复,
所以第 11 次只有一个请求会去扣星星. 扣不成 (星星不够) 就把号码还回去; 这时同一瞬间排在后面的
一两次可能拿到 12、13 不用扣就过了, 能接受 (每分钟 30 次的闸管着上限).

依次检查; 后面的闸没过, 前面已经扣掉的要还回去 (refund_quota): 被拒绝的调用不该占额度.
"""

import math
from datetime import UTC, datetime, time, timedelta
from typing import Literal

from app.core.config import get_settings
from app.core.db import Database
from app.core.logs import LogEvent, log_event
from app.modules.auth.repositories import access_token_usage as usage
from app.modules.auth.schemas import CallRefused, TokenCaller
from app.modules.settings import api as settings

USAGE_DAYS = 30  # 用量留多久 (界面只看 7 天)


def _now() -> datetime:
    """单独一个函数: 测试里换掉它来模拟「过了一分钟」."""
    return datetime.now(UTC)


Limit = Literal["token_minute", "token_day", "user_day"]


async def admit(db: Database, caller: TokenCaller, tool: str) -> CallRefused | None:
    """放行 → 记一笔用量, 返回 None; 撞了哪道闸 → 不记用量, 返回 CallRefused."""
    s = get_settings()
    on_stars = s.stars_on
    now = _now()
    day = now.date().isoformat()
    minute = now.replace(second=0, microsecond=0)
    next_minute = minute + timedelta(minutes=1)
    tomorrow = datetime.combine(now.date() + timedelta(days=1), time(), UTC)
    # (哪道闸, 计数器的键, 上限, 什么时候重置)
    gates: list[tuple[Limit, str, int, datetime]] = [
        (
            "token_minute",
            f"mcp_min:{caller.token_id}:{minute:%Y-%m-%dT%H:%M}",
            s.mcp_calls_per_minute_per_token,
            next_minute,
        ),
        ("token_day", f"mcp_day:{caller.token_id}:{day}", s.mcp_calls_per_day_per_token, tomorrow),
    ]
    if not on_stars:
        gates.append(
            (
                "user_day",
                f"mcp_user_day:{caller.user_id}:{day}",
                s.mcp_calls_per_day_per_user,
                tomorrow,
            )
        )

    consumed: list[str] = []

    async def give_back() -> None:
        for done in consumed:
            await settings.refund_quota(db, done)

    for limit, key, max_calls, resets_at in gates:
        # 计数器过了重置时间再留一天才删 (TTL), 排查问题时还看得到
        if await settings.try_consume_quota(db, key, max_calls, resets_at + timedelta(days=1)):
            consumed.append(key)
            continue
        await give_back()
        log_event(
            LogEvent.ACCESS_TOKEN_RATE_LIMITED,
            user=caller.user_id,
            token=caller.token_id,
            limit=limit,
            max_calls=max_calls,
            tool=tool,
        )
        retry = max(1, math.ceil((resets_at - now).total_seconds()))
        return CallRefused(limit=limit, max_calls=max_calls, retry_after_seconds=retry)

    spent = 0
    if on_stars:
        per_star = s.mcp_calls_per_star
        calls_key = f"mcp_calls:{caller.user_id}:{day}"
        n = await settings.add_quota(db, calls_key, 1, tomorrow + timedelta(days=1))
        if (n - 1) % per_star == 0:  # 第 1、11、21… 次: 先扣 1 颗, 管接下来的 per_star 次
            if await settings.spend_stars(db, caller.user_id, 1, now) is None:
                consumed.append(calls_key)
                await give_back()
                log_event(
                    LogEvent.ACCESS_TOKEN_RATE_LIMITED,
                    user=caller.user_id,
                    token=caller.token_id,
                    limit="stars",
                    max_calls=per_star,
                    tool=tool,
                )
                retry = max(1, math.ceil((tomorrow - now).total_seconds()))
                return CallRefused(limit="stars", max_calls=per_star, retry_after_seconds=retry)
            spent = 1

    await usage.record(
        db,
        token_id=caller.token_id,
        user_id=caller.user_id,
        day=day,
        tool=tool,
        expires_at=now + timedelta(days=USAGE_DAYS),
        stars=spent,
    )
    return None


async def usage_by_token(
    db: Database, token_ids: list[str]
) -> tuple[dict[str, dict[str, int]], dict[str, int]]:
    """最近 7 天 (今天和前 6 天, UTC): ({令牌: {工具: 次数}}, {令牌: 花了几颗星星})."""
    since = (_now().date() - timedelta(days=6)).isoformat()
    return await usage.by_token_and_tool(db, token_ids, since)
