"""星星 (docs/ideas/platform/stars.md; 花多少、送多少的现行数字和理由在 docs/release/stars-policy.md).
问答、练习、拍照共用的一个余额. 开关是 config.stars_enabled.

三本账, 按这个顺序花:

    赠送   quota 集合的计数器 "stars:<user>:<UTC 日期>" 记今天花了几颗; 每天 20 (只用网页的人 10), 零点换新计数器 = 回满
    奖励   star_wallets.rewarded: 达成里程碑得到的, 不过期
    购买   star_wallets.bought:   买加油包得到的, 不过期. 花钱买的留到最后用

    今天赠送的还剩 2 颗, 奖励的 1 颗, 开一轮要 4 颗  →  赠送扣 2 + 奖励扣 1 + 购买扣 1
    哪一步扣不成 (不够了) →  把前面扣的按原样退回, 这次不扣, 返回 None (上层报「用完了」)

每一步都是数据库里的一个原子操作 (带条件的 $inc). 两步之间被别的请求抢先了 (先读到还剩 2, 扣的时候只剩 1),
条件不满足就整次重来, 最多 3 次.
"""

from dataclasses import dataclass, field
from datetime import datetime, timedelta
from typing import Literal

from app.core.config import get_settings
from app.core.days import utc_day
from app.core.db import Database
from app.core.errors import PurchaseInvalidError, PurchaseTakenError, quota_details
from app.modules.settings.clients import app_store
from app.modules.settings.repositories import quota as quota_repo
from app.modules.settings.repositories import star_purchases, star_wallets
from app.modules.settings.repositories.star_wallets import BOOKS, Book
from app.modules.settings.schemas import (
    StarBalance,
    StarCosts,
    StarPurchaseResult,
    StarRewards,
    StarStep,
)
from app.modules.settings.services import app_users

Spend = Literal["ask", "learn", "photo"]


@dataclass(frozen=True)
class StarCharge:
    """一次花掉的星星: 退的时候按原样退回每一本账."""

    user_id: str
    daily_key: str
    daily: int  # 从今天赠送的里扣了几颗
    wallet: dict[Book, int] = field(default_factory=dict)  # 从奖励 / 购买里各扣了几颗


def cost(what: Spend) -> int:
    s = get_settings()
    return {"ask": s.star_cost_ask, "learn": s.star_cost_learn, "photo": s.star_cost_photo}[what]


def daily_key(user_id: str, now: datetime) -> str:
    return f"stars:{user_id}:{utc_day(now)[0].isoformat()}"


async def daily_limit(db: Database, user_id: str) -> int:
    s = get_settings()
    return s.stars_per_day if await app_users.is_app_user(db, user_id) else s.stars_per_day_web


async def spend(db: Database, user_id: str, amount: int, now: datetime) -> StarCharge | None:
    """花 amount 颗 (赠送 → 奖励 → 购买). 不够返回 None (什么都没扣)."""
    limit = await daily_limit(db, user_id)
    key = daily_key(user_id, now)
    expires = utc_day(now)[2] + timedelta(days=1)
    for _ in range(3):
        have = await star_wallets.books(db, user_id)
        from_daily = min(max(0, limit - await quota_repo.count(db, key)), amount)
        need = amount - from_daily
        plan: dict[Book, int] = {}
        for book in BOOKS:
            plan[book] = min(have[book], need)
            need -= plan[book]
        if need > 0:
            return None  # 三本账加起来都不够
        if from_daily and not await quota_repo.try_consume(db, key, limit, expires, from_daily):
            continue  # 读完之后被别的请求花掉了一些: 重新算
        charge = StarCharge(user_id, key, from_daily)
        ok = True
        for book in BOOKS:
            if not await star_wallets.take(db, user_id, book, plan[book], now):
                ok = False
                break
            if plan[book]:
                charge.wallet[book] = plan[book]
        if ok:
            return charge
        await refund(db, charge, now)  # 抢先了: 退回已经扣的, 重新算
    return None


async def refund(db: Database, charge: StarCharge, now: datetime) -> None:
    if charge.daily:
        await quota_repo.refund(db, charge.daily_key, charge.daily)
    for book, n in charge.wallet.items():
        await star_wallets.put_back(db, charge.user_id, book, n, now)


async def grant(
    db: Database, user_id: str, key: str, book: Book, amount: int, reason: str, now: datetime
) -> bool:
    """加不过期的星星 (奖励: 里程碑; 购买: 加油包). 同一个 key 只加一次."""
    if amount <= 0:
        return False
    return await star_wallets.grant(db, user_id, key, book, amount, reason, now)


def rewards() -> StarRewards:
    s = get_settings()
    return StarRewards(
        document=s.star_reward_document,
        answers=[StarStep(at=k, stars=v) for k, v in sorted(s.star_reward_answers.items())],
        days=[StarStep(at=k, stars=v) for k, v in sorted(s.star_reward_days.items())],
    )


async def balance(db: Database, user_id: str, now: datetime) -> StarBalance:
    limit = await daily_limit(db, user_id)
    used = await quota_repo.count(db, daily_key(user_id, now))
    have = await star_wallets.books(db, user_id)
    s = get_settings()
    return StarBalance(
        daily_limit=limit,
        app_daily_limit=s.stars_per_day,
        daily_left=max(0, limit - used),
        rewarded=have["rewarded"],
        bought=have["bought"],
        resets_at=utc_day(now)[2],
        costs=StarCosts(ask=s.star_cost_ask, learn=s.star_cost_learn, photo=s.star_cost_photo),
        rewards=rewards(),
    )


async def exhausted_details(
    db: Database, user_id: str, needed: int, now: datetime
) -> dict[str, object]:
    """「星星不够」的错误 details: 统一的 quota (今天赠送的那部分) + 这次要几颗、不过期的 (奖励 + 购买) 还有几颗."""
    b = await balance(db, user_id, now)
    return quota_details(
        "stars",
        limit=b.daily_limit,
        used=b.daily_limit - b.daily_left,
        resets_at=b.resets_at,
        needed=needed,
        extra=b.rewarded + b.bought,
    )


async def redeem_purchase(db: Database, user_id: str, signed_transaction: str, now: datetime) -> StarPurchaseResult:
    """App 买完加油包: 验苹果的签名 → 这笔交易记到这个人名下 → 星星记进「购买」.

    同一笔交易再来一次 (App 没收到回应又发了一次、下次打开 App 时重放): 不会重复加, 照样返回成功,
    App 才能把这笔交易在苹果那边了结 (finishTransaction), 不然每次打开都会重放.
    """
    tx = app_store.verify_transaction(signed_transaction)
    stars = get_settings().star_packs.get(tx.productId or "") if tx else None
    if tx is None or not tx.transactionId or stars is None or tx.revocationDate is not None:
        raise PurchaseInvalidError("this App Store transaction could not be verified")
    env = tx.rawEnvironment or ""
    owner = await star_purchases.claim(db, tx.transactionId, user_id, tx.productId or "", stars, env, now)
    if owner != user_id:
        raise PurchaseTakenError("this App Store transaction was already redeemed by another account")
    await grant(db, user_id, f"iap:{tx.transactionId}", "bought", stars, "pack", now)
    return StarPurchaseResult(stars=stars, balance=await balance(db, user_id, now))
