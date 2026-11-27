"""上架前的防刷: 平台模型每日花费熔断, 每人同时在出的回答数, 发短信的几道上限.

(docs/ideas/engineering/production-readiness.md 第三节 "被刷钱" 和第一节 "一个人别拖垮所有人")
"""

import asyncio
import logging
from collections.abc import AsyncIterator, Sequence
from datetime import UTC, datetime, timedelta

import pytest
import sentry_sdk
from app.core.config import get_settings
from app.core.errors import ErrorCode, TooManyAnswersError
from app.llm import DEFAULT_OPTIONS, ChatMessage, GenerationOptions, StreamEvent, TextDelta
from app.main import app
from app.modules.ask.services import ask as ask_service
from app.modules.auth.clients.sms import FakeSms, get_sms
from app.modules.settings.repositories import answer_slots as slots_repo
from app.modules.settings.services import answer_slots
from tests.ask_helpers import ask, make_ready_kb
from tests.conftest import ALICE, FakeLLM, as_user, make_kb
from tests.test_llm_settings import save_key

# - 平台模型每日花费熔断 -
# 假模型每次回答记 12 + 3 = 15 个 token


@pytest.fixture
def budget(client, monkeypatch):
    def set_budget(tokens: int | None) -> None:
        monkeypatch.setattr(get_settings(), "platform_daily_token_budget", tokens)

    return set_budget


async def test_free_answers_stop_when_the_platform_budget_is_used_up(
    client, db, use_llm, budget, caplog
) -> None:
    budget(20)  # 警告线 16, 预算 20
    use_llm(FakeLLM(["hi"]))
    kb = await make_ready_kb(client, db)
    with caplog.at_level(logging.INFO, logger="askfolio"):
        assert (await ask(client, kb)).status_code == 200  # 15: 还没到警告线
        assert "L0401" not in caplog.text
        assert (await ask(client, kb)).status_code == 200  # 30: 越过警告线和预算
        r = await ask(client, kb)
        assert r.status_code == 429
        body = r.json()
        assert body["code"] == ErrorCode.PLATFORM_BUDGET_EXHAUSTED
        assert body["retryable"] is True and "resets_at" in body["details"]
        assert (await ask(client, kb)).status_code == 429
    # 一天只报一次: 警告一条, 熔断一条 (ERROR, Sentry 会收到)
    assert caplog.text.count("L0401") == 1
    tripped = [r for r in caplog.records if "L0402" in r.getMessage()]
    assert len(tripped) == 1 and tripped[0].levelno == logging.ERROR
    # 被熔断拒绝的两次没有扣用户的免费次数
    today = datetime.now(UTC).date().isoformat()
    assert (await db.quota.find_one({"_id": f"{ALICE}:{today}"}))["count"] == 2


async def test_users_with_their_own_key_are_not_affected(
    client, db, use_llm, use_own_llm, budget
) -> None:
    budget(1)
    platform = use_llm(FakeLLM(["platform"]))
    own = FakeLLM(["mine"])
    use_own_llm(own)
    kb = await make_ready_kb(client, db)
    assert (await ask(client, kb)).status_code == 200  # 平台: 15 个 token, 熔断
    assert (await save_key(client)).status_code == 200
    r = await ask(client, kb)
    assert r.status_code == 200 and "mine" in r.text
    assert len(platform.calls) == 1
    # 用户自己的 key 花的不算进平台的预算
    today = datetime.now(UTC).date().isoformat()
    assert (await db.quota.find_one({"_id": f"platform-tokens:{today}"}))["count"] == 15


async def test_concept_maps_are_paused_too(client, db, use_llm, budget) -> None:
    budget(1)
    use_llm(FakeLLM(["hi"]))
    kb = await make_ready_kb(client, db)
    await ask(client, kb)
    r = await client.post(f"/knowledge-bases/{kb}/graph", headers=as_user(ALICE))
    assert r.status_code == 429
    assert r.json()["code"] == ErrorCode.PLATFORM_BUDGET_EXHAUSTED


async def test_no_budget_means_no_breaker(client, db, use_llm, budget) -> None:
    budget(None)
    use_llm(FakeLLM(["hi"]))
    kb = await make_ready_kb(client, db)
    for _ in range(3):
        assert (await ask(client, kb)).status_code == 200


# - 每人同时在出的回答数 -


async def test_slots_are_limited_per_user_and_come_back(client, db) -> None:
    first = await answer_slots.take(db, ALICE)
    await answer_slots.take(db, ALICE)
    with pytest.raises(TooManyAnswersError):
        await answer_slots.take(db, ALICE)
    await answer_slots.take(db, "github:2")  # 别人不受影响
    await first.release()
    await first.release()  # 还两次只算一次
    await answer_slots.take(db, ALICE)


async def test_a_slot_left_behind_by_a_dead_process_expires(client, db) -> None:
    # 两个名额被一个崩掉的进程占着, 没人归还
    long_ago = datetime.now(UTC) - timedelta(hours=1)
    await answer_slots.take(db, ALICE, now=long_ago)
    await answer_slots.take(db, ALICE, now=long_ago)
    # 到期 (5 分钟) 以后自动作废
    await answer_slots.take(db, ALICE)
    assert await slots_repo.held(db, ALICE, datetime.now(UTC)) == 1


async def test_ask_is_refused_while_two_answers_are_in_progress(client, db, use_llm) -> None:
    use_llm(FakeLLM(["hi"]))
    kb = await make_ready_kb(client, db)
    held = [await answer_slots.take(db, ALICE), await answer_slots.take(db, ALICE)]
    r = await ask(client, kb)
    assert r.status_code == 429
    assert r.json()["code"] == ErrorCode.TOO_MANY_ANSWERS
    for slot in held:
        await slot.release()
    assert (await ask(client, kb)).status_code == 200
    # 写完了就还: 一个都不占着
    assert await slots_repo.held(db, ALICE, datetime.now(UTC)) == 0


async def test_a_refused_request_gives_the_slot_back(client, db) -> None:
    """准备阶段就失败 (知识库不存在) 也要还, 不能白占 5 分钟."""
    kb = await make_kb(client)
    await client.post(
        f"/knowledge-bases/{kb}x/ask", json={"question": "hi"}, headers=as_user(ALICE)
    )
    assert await slots_repo.held(db, ALICE, datetime.now(UTC)) == 0


class HangingLLM(FakeLLM):
    """吐出第一段以后就一直等 (像一个很慢的模型), 用来模拟 "用户在回答写到一半时断开"."""

    async def stream(
        self,
        *,
        system: str,
        messages: Sequence[ChatMessage],
        options: GenerationOptions = DEFAULT_OPTIONS,
    ) -> AsyncIterator[StreamEvent]:
        yield TextDelta("first")
        await asyncio.Event().wait()


async def _start(db, kb: str):
    return await ask_service.start_answer(db, HangingLLM([]), lambda *a: None, ALICE, kb, "hi")  # type: ignore[arg-type]


async def test_the_slot_comes_back_when_the_client_disconnects(client, db) -> None:
    kb = await make_ready_kb(client, db)
    now = lambda: datetime.now(UTC)  # noqa: E731

    # 断开的一种: 生成器被关闭 (aclose)
    events = await _start(db, kb)
    await anext(events)
    assert await slots_repo.held(db, ALICE, now()) == 1
    await events.aclose()
    assert await slots_repo.held(db, ALICE, now()) == 0

    # 另一种 (Starlette 的做法): 正在等下一段时, 整个任务被取消
    events = await _start(db, kb)

    async def read_all() -> None:
        async for _ in events:
            pass

    task = asyncio.create_task(read_all())
    await asyncio.sleep(0.05)
    assert await slots_repo.held(db, ALICE, now()) == 1
    task.cancel()
    with pytest.raises(asyncio.CancelledError):
        await task
    assert await slots_repo.held(db, ALICE, now()) == 0


# - 发短信的上限 -


class CountingSms(FakeSms):
    def __init__(self) -> None:
        self.sent: list[str] = []

    async def send_code(self, phone: str) -> None:
        self.sent.append(phone)


@pytest.fixture
def sms(client):
    fake = CountingSms()
    app.dependency_overrides[get_sms] = lambda: fake
    yield fake
    app.dependency_overrides.pop(get_sms, None)


def phone(i: int, prefix: str | None = None) -> str:
    """第 i 个号码. 不给 prefix: 每个号码在不同的号段 (前 7 位不同)."""
    if prefix:
        return f"{prefix}{i:04d}"
    return f"13{i:03d}{i:06d}"


async def send(client, number: str, ip: str = "1.2.3.4"):
    return await client.post("/auth/phone/code", json={"phone": number, "client_ip": ip})


async def test_one_ip_can_send_ten_per_hour(client, sms) -> None:
    for i in range(10):
        assert (await send(client, phone(i))).status_code == 200
    r = await send(client, phone(10))
    assert r.status_code == 429
    assert r.json()["code"] == ErrorCode.PHONE_CODE_TOO_FREQUENT
    assert 0 < r.json()["details"]["retry_after"] <= 3600
    assert (await send(client, phone(10), ip="5.6.7.8")).status_code == 200


async def test_one_number_prefix_can_receive_twenty_per_day(client, sms) -> None:
    for i in range(20):
        assert (await send(client, phone(i, "1380013"), ip=f"10.0.0.{i}")).status_code == 200
    assert (await send(client, phone(20, "1380013"), ip="10.0.1.1")).status_code == 429
    assert (await send(client, phone(20, "1390013"), ip="10.0.1.1")).status_code == 200


async def test_the_global_hourly_cap_warns_once(client, sms, monkeypatch, caplog) -> None:
    monkeypatch.setattr(get_settings(), "sms_per_hour", 3)
    sent_to_sentry: list[str] = []
    monkeypatch.setattr(sentry_sdk, "capture_message", lambda m, **kw: sent_to_sentry.append(m))
    with caplog.at_level(logging.INFO, logger="askfolio"):
        for i in range(3):
            assert (await send(client, phone(i), ip=f"10.0.0.{i}")).status_code == 200
        for i in range(3, 6):
            assert (await send(client, phone(i), ip=f"10.0.0.{i}")).status_code == 429
    assert len(sms.sent) == 3
    warned = [r for r in caplog.records if "L0510" in r.getMessage()]
    assert len(warned) == 1 and warned[0].levelno == logging.WARNING
    # WARNING 级别的 Sentry 默认不收, 这条单独发过去了 (好在 Sentry 里设报警)
    assert len(sent_to_sentry) == 1 and "L0510" in sent_to_sentry[0]


async def test_a_forged_forwarded_for_does_not_dodge_the_ip_limit(client, sms, monkeypatch) -> None:
    """App 直接连后端: IP 取 X-Forwarded-For 从右数第 1 个 (平台的负载均衡追加的), 左边的随便填也没用."""
    monkeypatch.setattr(get_settings(), "sms_per_ip_per_hour", 2)
    for i, forged in enumerate(["1.1.1.1", "2.2.2.2"]):
        r = await client.post(
            "/session/phone/code",
            json={"phone": phone(i)},
            headers={"X-Forwarded-For": f"{forged}, 9.9.9.9"},
        )
        assert r.status_code == 200
    r = await client.post(
        "/session/phone/code",
        json={"phone": phone(5)},
        headers={"X-Forwarded-For": "3.3.3.3, 9.9.9.9"},
    )
    assert r.status_code == 429
