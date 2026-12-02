"""星星 (docs/ideas/platform/stars.md): 问答、练习、拍照共用一个余额, 先花每天送的再花不过期的; 里程碑送星星."""

from datetime import UTC, datetime, timedelta

import pytest
from app.core.config import get_settings
from app.core.errors import ErrorCode
from app.modules.settings.repositories import star_wallets
from app.modules.settings.services import stars
from tests.ask_helpers import ask, make_ready_kb
from tests.conftest import ALICE, FakeLLM, as_user, make_kb
from tests.test_learn_api import answer, start  # noqa: F401
from tests.test_learn_api import learn as learn  # noqa: F401  (fixture)
from tests.test_photos import add_page, photo
from tests.test_photos import transcriber as transcriber  # noqa: F401  (fixture)


@pytest.fixture(autouse=True)
def stars_on(client, monkeypatch) -> None:  # 在 client 之后: client 会重建设置
    monkeypatch.setattr(get_settings(), "stars_enabled", True)


async def balance(client) -> dict:
    r = await client.get("/me/stars", headers=as_user(ALICE))
    assert r.status_code == 200
    return r.json()["data"]


async def test_the_balance_starts_with_todays_gift(client) -> None:
    b = await balance(client)
    s = get_settings()
    assert (b["daily_limit"], b["daily_left"], b["rewarded"], b["bought"]) == (s.stars_per_day, s.stars_per_day, 0, 0)
    assert b["costs"] == {"ask": 1, "learn": 4, "photo": 1}
    tomorrow = (datetime.now(UTC).date() + timedelta(days=1)).isoformat()
    assert b["resets_at"].startswith(tomorrow)


async def test_web_only_users_get_half(client, real_app_user_check) -> None:
    assert (await balance(client))["daily_limit"] == get_settings().stars_per_day_web


async def test_spent_in_order_gift_then_rewarded_then_bought(db) -> None:
    now = datetime.now(UTC)
    await stars.grant(db, ALICE, "milestone:x", "rewarded", 3, "milestone", now)
    await stars.grant(db, ALICE, "pack:x", "bought", 10, "pack", now)
    first = await stars.spend(db, ALICE, 18, now)
    assert first is not None and (first.daily, first.wallet) == (18, {})
    # 赠送的只剩 2 颗, 要 6 颗: 2 颗赠送 + 3 颗奖励 + 1 颗购买 (花钱买的最后用)
    second = await stars.spend(db, ALICE, 6, now)
    assert second is not None and (second.daily, second.wallet) == (2, {"rewarded": 3, "bought": 1})
    assert await star_wallets.books(db, ALICE) == {"rewarded": 0, "bought": 9}
    # 不够: 什么都不扣
    assert await stars.spend(db, ALICE, 10, now) is None
    assert await star_wallets.books(db, ALICE) == {"rewarded": 0, "bought": 9}
    # 退回: 按原样回到每一本账
    await stars.refund(db, second, now)
    b = await stars.balance(db, ALICE, now)
    assert (b.daily_left, b.rewarded, b.bought) == (2, 3, 10)


async def test_a_grant_is_given_once(db) -> None:
    now = datetime.now(UTC)
    assert await stars.grant(db, ALICE, "milestone:answers:100", "rewarded", 50, "milestone", now)
    assert not await stars.grant(db, ALICE, "milestone:answers:100", "rewarded", 50, "milestone", now)
    assert await star_wallets.books(db, ALICE) == {"rewarded": 50, "bought": 0}


async def test_asking_costs_one_star_and_runs_out(client, db, use_llm, monkeypatch) -> None:
    monkeypatch.setattr(get_settings(), "stars_per_day", 2)
    use_llm(FakeLLM(["ok"]))
    kb_id = await make_ready_kb(client, db)
    for _ in range(2):
        assert (await ask(client, kb_id)).status_code == 200
    assert (await balance(client))["daily_left"] == 0
    r = await ask(client, kb_id)
    assert r.status_code == 429
    # 错误码不变 (旧版 App 认得), details.quota 说是星星
    assert r.json()["code"] == ErrorCode.FREE_TURNS_EXHAUSTED
    q = r.json()["details"]
    assert q["quota"]["kind"] == "stars" and (q["needed"], q["extra"]) == (1, 0)
    # 不再数原来的问答次数
    assert (
        await db["quota"].find_one({"_id": f"{ALICE}:{datetime.now(UTC).date().isoformat()}"})
        is None
    )


async def test_a_round_costs_four_and_extra_stars_cover_it(client, db, learn, monkeypatch) -> None:  # noqa: F811
    monkeypatch.setattr(get_settings(), "stars_per_day", 6)
    kb_id = await make_kb(client)
    assert (await start(client, kb_id)).status_code == 201  # 6 → 2
    r = await start(client, kb_id)
    assert r.status_code == 429
    assert r.json()["code"] == ErrorCode.LEARN_ROUNDS_EXHAUSTED
    assert r.json()["details"]["quota"]["kind"] == "stars"
    await stars.grant(db, ALICE, "pack", "bought", 5, "test", datetime.now(UTC))
    assert (await start(client, kb_id)).status_code == 201  # 2 颗赠送 + 2 颗购买
    b = await balance(client)
    assert (b["daily_left"], b["bought"]) == (0, 3)


async def test_a_photo_page_costs_one_star(client, transcriber, monkeypatch) -> None:  # noqa: F811
    monkeypatch.setattr(get_settings(), "stars_per_day", 1)
    monkeypatch.setattr(get_settings(), "photo_pages_per_day", 0)  # 开着星星时不看页数
    kb_id = await make_kb(client)
    assert (await add_page(client, kb_id, photo("one"))).status_code == 201
    r = await add_page(client, kb_id, photo("two"))
    assert r.status_code == 429
    assert r.json()["code"] == ErrorCode.PHOTO_PAGES_EXHAUSTED
    assert r.json()["details"]["quota"]["kind"] == "stars"


async def test_a_photo_that_could_not_be_read_is_refunded(client, transcriber) -> None:  # noqa: F811
    async def broken(image: bytes, mime: str):
        raise RuntimeError("provider down")

    transcriber.transcribe = broken
    kb_id = await make_kb(client)
    with pytest.raises(RuntimeError):
        await add_page(client, kb_id, photo())
    b = await balance(client)
    assert b["daily_left"] == b["daily_limit"]


async def test_features_say_stars_are_on(client) -> None:
    assert (await client.get("/app/config")).json()["data"]["features"]["stars"] is True


async def test_next_milestones_show_progress_and_reward(client, db) -> None:
    await db.learn_answers.insert_many(
        [
            {"owner_id": ALICE, "kb_id": "k", "doc_id": "d", "section_id": "d:0", "round_id": "r",
             "right": True, "answered_at": datetime.now(UTC)}
            for _ in range(42)
        ]
    )
    r = await client.get("/me/learn/milestones/next", headers=as_user(ALICE))
    rows = {row["kind"]: row for row in r.json()["data"]}
    s = get_settings()
    assert rows["answers"] == {"kind": "answers", "current": 42, "target": 100, "reward": s.star_reward_answers[100]}
    assert rows["days"] == {"kind": "days", "current": 1, "target": 30, "reward": s.star_reward_days[30]}


# - 加油包 (App 内购买) -


class _Tx:
    def __init__(self, tid: str, product: str = "askfolio.stars.350", revoked: bool = False) -> None:
        self.transactionId = tid
        self.productId = product
        self.revocationDate = 1 if revoked else None
        self.rawEnvironment = "Sandbox"


async def _redeem(client, user=ALICE):
    return await client.post("/me/stars/purchases", json={"signed_transaction": "jws"}, headers=as_user(user))


async def test_a_pack_goes_into_bought_once(client, monkeypatch) -> None:
    from app.modules.settings.clients import app_store

    monkeypatch.setattr(app_store, "verify_transaction", lambda signed: _Tx("t1"))
    r = await _redeem(client)
    assert r.status_code == 200
    data = r.json()["data"]
    assert data["stars"] == 350 and data["balance"]["bought"] == 350
    # App 没收到回应又交了一次: 不重复加, 照样成功 (App 才能在苹果那边了结这笔交易)
    again = (await _redeem(client)).json()["data"]
    assert again["balance"]["bought"] == 350


async def test_someone_elses_transaction_is_refused(client, monkeypatch) -> None:
    from app.modules.settings.clients import app_store
    from tests.conftest import BOB

    monkeypatch.setattr(app_store, "verify_transaction", lambda signed: _Tx("t2"))
    assert (await _redeem(client)).status_code == 200
    r = await _redeem(client, user=BOB)
    assert r.status_code == 409 and r.json()["code"] == ErrorCode.PURCHASE_TAKEN


@pytest.mark.parametrize("tx", [None, _Tx("t3", product="askfolio.unknown"), _Tx("t4", revoked=True)])
async def test_unverifiable_purchases_are_refused(client, monkeypatch, tx) -> None:
    from app.modules.settings.clients import app_store

    monkeypatch.setattr(app_store, "verify_transaction", lambda signed: tx)
    r = await _redeem(client)
    assert r.status_code == 422 and r.json()["code"] == ErrorCode.PURCHASE_INVALID
    assert (await balance(client))["bought"] == 0


def test_the_real_verifier_rejects_a_forged_transaction() -> None:
    from app.modules.settings.clients import app_store

    assert app_store.verify_transaction("eyJhbGciOiJFUzI1NiJ9.eyJ0cmFuc2FjdGlvbklkIjoiMSJ9.c2ln") is None
