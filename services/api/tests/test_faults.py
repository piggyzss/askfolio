"""故障演练开关 (app/core/faults.py): 配了的步骤按配置失败 / 变慢, 没配的照常; 线上不许开."""

import logging

import pytest
from app.core.config import Settings, get_settings
from app.core.errors import LLMUnavailableError
from app.core.faults import _parsed
from app.llm import Completion, TextDelta, timed
from pydantic import ValidationError
from tests.conftest import FakeLLM


@pytest.fixture
def faults(monkeypatch):
    def set_(spec: str) -> None:
        monkeypatch.setenv("ASKFOLIO_FAULTS", spec)
        get_settings.cache_clear()

    yield set_
    monkeypatch.delenv("ASKFOLIO_FAULTS", raising=False)
    get_settings.cache_clear()


def test_parse() -> None:
    assert _parsed("grade=slow:2.5, sms=account,") == {
        "grade": ("slow", 2.5),
        "sms": ("account", 0.0),
    }


async def collect(step: str) -> list:
    llm = FakeLLM(["ok"])
    events = [e async for e in timed(llm.stream(system="", messages=[]), step)]  # type: ignore[arg-type]
    assert llm.closed  # 出错时里面的流也关掉了
    return events


async def test_only_the_configured_step_fails(faults) -> None:
    faults("grade=error")
    with pytest.raises(LLMUnavailableError):
        await collect("grade")
    assert isinstance((await collect("ask"))[-1], Completion)  # 别的步骤照常


async def test_midway_yields_a_bit_then_fails(faults) -> None:
    faults("*=midway")
    seen: list = []
    with pytest.raises(LLMUnavailableError):
        async for e in timed(FakeLLM(["ok"]).stream(system="", messages=[]), "ask"):
            seen.append(e)
    assert [type(e) for e in seen] == [TextDelta]


async def test_slow_still_answers_and_the_wait_is_timed(faults) -> None:
    faults("grade=slow:0.05")
    done = (await collect("grade"))[-1]
    assert isinstance(done, Completion) and done.total_ms is not None and done.total_ms >= 50


async def test_sms_account_problem_goes_through_the_real_error_handling(
    client, faults, caplog
) -> None:
    faults("sms=account")
    with caplog.at_level(logging.INFO):
        r = await client.post(
            "/auth/phone/code", json={"phone": "13800138000", "client_ip": "1.2.3.4"}
        )
    # 用户只看到「暂时不可用」; 日志里记成我们账号的问题 (L0502), 提醒去控制台处理
    body = r.json()
    assert (r.status_code, body["code"], body["retryable"]) == (503, 5030501, True)
    assert "L0502" in caplog.text and "isv.OUT_OF_SERVICE" in caplog.text


def test_refused_outside_development(monkeypatch) -> None:
    monkeypatch.setenv("ASKFOLIO_ENVIRONMENT", "production")
    monkeypatch.setenv("ASKFOLIO_INTERNAL_API_KEY", "s3cret")
    monkeypatch.setenv("ASKFOLIO_EMBEDDING_API_KEY", "k")
    with pytest.raises(ValidationError, match="ASKFOLIO_FAULTS"):
        Settings(_env_file=None, faults="grade=error")


# - 总时限: 服务商卡住时不让用户干等 (故障演练发现最坏要等 3 分钟) -


async def test_a_step_that_takes_too_long_is_reported_as_busy(faults, monkeypatch) -> None:
    from app.llm import structured

    faults("grade=slow:1")
    monkeypatch.setitem(structured.DEADLINES, "grade", 0.05)

    async def ignore(_: Completion) -> None:
        return None

    with pytest.raises(LLMUnavailableError, match="longer than"):
        await structured.ask_json(FakeLLM(["{}"]), ignore, "", "", 100, step="grade")


async def test_no_first_token_in_time_refunds_the_turn(client, db, use_llm, faults, monkeypatch):
    from app.modules.ask.services import ask as ask_service
    from tests.ask_helpers import ask, make_ready_kb
    from tests.test_llm_settings import get_settings_json

    faults("ask=slow:1")
    monkeypatch.setattr(ask_service, "FIRST_TOKEN_DEADLINE", 0.05)
    use_llm(FakeLLM(["ok"]))
    kb_id = await make_ready_kb(client, db)

    r = await ask(client, kb_id)
    assert (r.status_code, r.json()["retryable"]) == (503, True)
    assert (await get_settings_json(client))["free_turns"]["used"] == 0
