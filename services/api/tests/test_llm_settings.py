"""自带模型 (BYOK) 和每日免费额度.

两个假网关: use_llm 是平台的 key, use_own_llm 是用户自己的 key.
断言 "这次用的是谁的", 就看哪个假网关被调用了.
"""

from app.core.errors import ErrorCode, LLMRequestError
from tests.ask_helpers import ask, make_ready_kb
from tests.conftest import ALICE, BOB, FakeLLM, as_user

KEY = "sk-test-1234567890abcd"


async def save_key(client, *, provider="openai", model="gpt-5", api_key=KEY, user=ALICE):
    body: dict[str, str] = {"provider": provider, "model": model}
    if api_key is not None:
        body["api_key"] = api_key
    return await client.put("/me/llm-settings/credential", json=body, headers=as_user(user))


async def get_settings_json(client, user=ALICE):
    r = await client.get("/me/llm-settings", headers=as_user(user))
    assert r.status_code == 200
    return r.json()["data"]


# - 免费额度 -


async def test_free_turns_run_out_after_the_daily_limit(client, db, use_llm):
    use_llm(FakeLLM(["ok"]))
    kb_id = await make_ready_kb(client, db)

    for _ in range(6):
        assert (await ask(client, kb_id)).status_code == 200
    r = await ask(client, kb_id)

    assert r.status_code == 429
    error = r.json()
    assert error["code"] == ErrorCode.FREE_TURNS_EXHAUSTED
    assert error["retryable"] is False
    assert error["details"]["limit"] == 6
    assert "resets_at" in error["details"]
    turns = (await get_settings_json(client))["free_turns"]
    assert (turns["used"], turns["limit"], turns["available"]) == (6, 6, True)


async def test_web_only_users_get_fewer_free_answers(client, db, use_llm, real_app_user_check):
    """只用网页 (没在手机 App 里登录过) 每天 3 次; 用完时告诉他在 App 里登录后能有几次. 登录过 App 就是 6 次 (同一个计数器)."""
    use_llm(FakeLLM(["ok"]))
    kb_id = await make_ready_kb(client, db)
    turns = (await get_settings_json(client))["free_turns"]
    assert (turns["limit"], turns["app_limit"]) == (3, 6)

    for _ in range(3):
        assert (await ask(client, kb_id)).status_code == 200
    r = await ask(client, kb_id)
    assert r.status_code == 429
    details = r.json()["details"]
    assert (details["limit"], details["app_limit"]) == (3, 6)

    # 在 App 里登录过以后: 当天还剩 3 次
    from datetime import UTC, datetime

    await db["users"].update_one({"_id": ALICE}, {"$set": {"app_since": datetime.now(UTC)}}, upsert=True)
    turns = (await get_settings_json(client))["free_turns"]
    assert (turns["used"], turns["limit"], turns["app_limit"]) == (3, 6, None)
    assert (await ask(client, kb_id)).status_code == 200


async def test_quota_is_per_user(client, db, use_llm):
    use_llm(FakeLLM(["ok"]))
    alice_kb = await make_ready_kb(client, db, ALICE)
    bob_kb = await make_ready_kb(client, db, BOB)
    for _ in range(6):
        await ask(client, alice_kb)

    assert (await ask(client, bob_kb, user=BOB)).status_code == 200


async def test_failure_before_first_chunk_refunds_the_turn(client, db, use_llm):
    use_llm(FakeLLM(["a"], fail_at=0))
    kb_id = await make_ready_kb(client, db)

    assert (await ask(client, kb_id)).status_code == 503

    # 用户什么都没拿到, 这次不算
    assert (await get_settings_json(client))["free_turns"]["used"] == 0


async def test_failure_mid_stream_refunds_the_turn(client, db, use_llm):
    """流到一半模型出错 (故障演练发现的): 用户只拿到半句和一条错误, 这次也不算."""
    use_llm(FakeLLM(["a", "b"], fail_at=1))
    kb_id = await make_ready_kb(client, db)

    r = await ask(client, kb_id)
    assert r.status_code == 200 and "event: error" in r.text
    assert (await get_settings_json(client))["free_turns"]["used"] == 0


async def test_platform_daily_cap_protects_the_bill(client, db, use_llm, monkeypatch):
    from app.core.config import get_settings

    monkeypatch.setenv("ASKFOLIO_PLATFORM_DAILY_TURN_CAP", "1")
    get_settings.cache_clear()
    use_llm(FakeLLM(["ok"]))
    alice_kb = await make_ready_kb(client, db, ALICE)
    bob_kb = await make_ready_kb(client, db, BOB)

    assert (await ask(client, alice_kb)).status_code == 200
    r = await ask(client, bob_kb, user=BOB)

    assert r.status_code == 429
    # 全平台满了, Bob 那一次被退回去: 他自己的额度一次都没用
    assert (await get_settings_json(client, BOB))["free_turns"]["used"] == 0


# - 自己的 key -


async def test_saving_a_key_verifies_it_and_never_returns_it(client, db, use_own_llm):
    built = use_own_llm(FakeLLM(["OK"]))

    r = await save_key(client)

    assert r.status_code == 200
    assert built == [("openai", "gpt-5", KEY)]  # 保存前真的用它请求了一次
    credential = r.json()["data"]["credential"]
    assert credential["provider"] == "openai"
    assert credential["model"] == "gpt-5"
    assert credential["key_last4"] == "abcd"
    assert KEY not in r.text
    # 数据库里也只有密文
    stored = await db["users"].find_one({"_id": ALICE})
    assert KEY not in str(stored)


async def test_rejected_key_is_not_saved(client, use_own_llm):
    use_own_llm(FakeLLM(["x"], fail_at=0, error=LLMRequestError("HTTP 401")))

    r = await save_key(client)

    assert r.status_code == 422
    assert r.json()["code"] == ErrorCode.USER_LLM_REJECTED
    assert (await get_settings_json(client))["credential"] is None


async def test_changing_only_the_model_keeps_the_stored_key(client, use_own_llm):
    built = use_own_llm(FakeLLM(["OK"]))
    await save_key(client)

    r = await save_key(client, model="gpt-5-mini", api_key=None)

    assert r.status_code == 200
    assert built[-1] == ("openai", "gpt-5-mini", KEY)


async def test_switching_provider_requires_a_new_key(client, use_own_llm):
    use_own_llm(FakeLLM(["OK"]))
    await save_key(client)

    r = await save_key(client, provider="deepseek", model="deepseek-chat", api_key=None)

    assert r.status_code == 422
    assert r.json()["code"] == ErrorCode.API_KEY_REQUIRED


async def test_unknown_provider_is_422(client):
    r = await save_key(client, provider="not-a-provider")
    assert r.status_code == 422
    assert r.json()["code"] == ErrorCode.VALIDATION_FAILED


async def test_own_key_takes_over_when_free_turns_run_out(client, db, use_llm, use_own_llm):
    platform = use_llm(FakeLLM(["platform"]))
    own = FakeLLM(["mine"])
    use_own_llm(own)
    kb_id = await make_ready_kb(client, db)
    await save_key(client)
    for _ in range(6):
        await ask(client, kb_id)
    calls_before = len(own.calls)

    r = await ask(client, kb_id)

    assert r.status_code == 200
    assert "mine" in r.text
    assert len(platform.calls) == 6
    assert len(own.calls) == calls_before + 1


async def test_prefer_own_key_skips_free_turns(client, db, use_llm, use_own_llm):
    platform = use_llm(FakeLLM(["platform"]))
    use_own_llm(FakeLLM(["mine"]))
    kb_id = await make_ready_kb(client, db)
    await save_key(client)
    r = await client.patch(
        "/me/llm-settings", json={"prefer_own_key": True}, headers=as_user(ALICE)
    )
    assert r.json()["data"]["prefer_own_key"] is True

    r = await ask(client, kb_id)

    assert "mine" in r.text
    assert platform.calls == []
    assert (await get_settings_json(client))["free_turns"]["used"] == 0


async def test_own_key_rejected_while_asking_points_to_settings(client, db, use_own_llm):
    fake = use_own_llm(FakeLLM(["OK"]))
    kb_id = await make_ready_kb(client, db)
    await save_key(client)
    # 保存之后 key 失效了 (比如在服务商那边被删了)
    del fake[:]
    use_own_llm(FakeLLM(["x"], fail_at=0, error=LLMRequestError("HTTP 401")))
    await client.patch("/me/llm-settings", json={"prefer_own_key": True}, headers=as_user(ALICE))

    r = await ask(client, kb_id)

    assert r.status_code == 422
    assert r.json()["code"] == ErrorCode.USER_LLM_REJECTED


async def test_deleting_the_key_turns_off_prefer_own_key(client, use_own_llm):
    use_own_llm(FakeLLM(["OK"]))
    await save_key(client)
    await client.patch("/me/llm-settings", json={"prefer_own_key": True}, headers=as_user(ALICE))

    r = await client.delete("/me/llm-settings/credential", headers=as_user(ALICE))

    assert r.json()["data"]["credential"] is None
    assert r.json()["data"]["prefer_own_key"] is False


async def test_no_platform_key_but_own_key_still_answers(client, db, use_own_llm, monkeypatch):
    from app.core.config import get_settings

    monkeypatch.delenv("ASKFOLIO_ANTHROPIC_API_KEY", raising=False)
    get_settings.cache_clear()
    use_own_llm(FakeLLM(["mine"]))
    kb_id = await make_ready_kb(client, db)
    await save_key(client)

    r = await ask(client, kb_id)

    assert r.status_code == 200
    assert "mine" in r.text
    assert (await get_settings_json(client))["free_turns"]["available"] is False


async def test_usage_is_recorded_with_its_source(client, db, use_llm):
    use_llm(FakeLLM(["ok"]))
    kb_id = await make_ready_kb(client, db)

    await ask(client, kb_id)

    rows = await db["llm_usage"].find({}).to_list(None)
    assert len(rows) == 1
    assert rows[0]["user_id"] == ALICE
    assert rows[0]["source"] == "platform"
    assert (rows[0]["input_tokens"], rows[0]["output_tokens"]) == (12, 3)
    # 哪一步 + 耗时: 成本统计按步骤分组 (scripts/llm_costs.py)
    assert rows[0]["step"] == "ask"
    assert rows[0]["total_ms"] >= rows[0]["first_token_ms"] >= 0


# - 一致性 -


def test_provider_ids_match_the_catalog():
    from typing import get_args

    from app.llm.providers import PROVIDERS, ProviderId

    # 加服务商时漏改一处, 这里就失败 (而不是等到运行时 KeyError)
    assert set(get_args(ProviderId)) == set(PROVIDERS)
    assert all(pid == p.id for pid, p in PROVIDERS.items())


def test_openai_stop_reasons_use_the_same_names_as_claude():
    from app.llm.chat.openai import _STOP_REASONS

    # 前端只认 end_turn / max_tokens / refusal (use-ask-stream.ts 的 STOP_NOTES)
    expected = {"stop": "end_turn", "length": "max_tokens", "content_filter": "refusal"}
    assert _STOP_REASONS == expected


async def test_undecryptable_key_counts_as_not_saved(client, db, use_llm, use_own_llm):
    """主密钥换过之后: 设置页和提问对 "有没有 key" 的判断必须一致."""
    use_llm(FakeLLM(["platform"]))
    use_own_llm(FakeLLM(["OK"]))
    kb_id = await make_ready_kb(client, db)
    await save_key(client)
    await client.patch("/me/llm-settings", json={"prefer_own_key": True}, headers=as_user(ALICE))
    await db["users"].update_one(
        {"_id": ALICE}, {"$set": {"llm.api_key_enc": "not-a-valid-token"}}
    )

    settings = await get_settings_json(client)
    r = await ask(client, kb_id)

    assert settings["credential"] is None
    assert settings["prefer_own_key"] is False
    assert "platform" in r.text


# - 平台服务商是配置项 -


def test_unknown_platform_provider_fails_at_startup(monkeypatch):
    import pytest
    from app.core.config import Settings
    from pydantic import ValidationError

    monkeypatch.setenv("ASKFOLIO_LLM_PROVIDER", "not-a-provider")
    with pytest.raises(ValidationError):
        Settings()


def test_platform_can_switch_to_an_openai_compatible_provider(monkeypatch):
    """换平台模型只改环境变量: 千问走 OpenAI 兼容网关, 用目录里千问的地址."""
    from app.core.config import get_settings
    from app.llm import build_gateway, get_llm
    from app.llm.chat.openai import OpenAIGateway
    from app.llm.gate import GatedGateway

    monkeypatch.setenv("ASKFOLIO_LLM_PROVIDER", "qwen")
    monkeypatch.setenv("ASKFOLIO_LLM_MODEL", "qwen-plus")
    monkeypatch.setenv("ASKFOLIO_LLM_API_KEY", "sk-qwen-test")
    get_settings.cache_clear()
    build_gateway.cache_clear()

    gated = get_llm()

    # 平台的网关外面套着全局闸门 (app/llm/gate.py), 里面才是真正的网关
    assert isinstance(gated, GatedGateway)
    gateway = gated.inner
    assert isinstance(gateway, OpenAIGateway)
    assert str(gateway._client.base_url).startswith("https://dashscope.aliyuncs.com")
    get_settings.cache_clear()


def test_reasoning_models_do_not_receive_temperature():
    """OpenAI 的推理模型收到 temperature 会 400 (设成多少都不行), 网关必须不传."""
    from app.llm import build_gateway, supports_temperature

    assert not supports_temperature("anthropic", "claude-sonnet-5-5")
    assert not supports_temperature("openai", "gpt-5")
    assert not supports_temperature("openai", "gpt-5-mini")
    assert not supports_temperature("openai", "o4-mini")
    assert not supports_temperature("openrouter", "openai/gpt-5")
    assert supports_temperature("openai", "gpt-5-chat-latest")
    assert supports_temperature("openai", "gpt-4.1")
    assert supports_temperature("gemini", "gemini-3.6-flash")
    assert supports_temperature("qwen", "qwen-plus")

    assert build_gateway("openai", "gpt-5", "sk-test")._send_temperature is False  # type: ignore[attr-defined]
    assert build_gateway("deepseek", "deepseek-chat", "sk-test")._send_temperature is True  # type: ignore[attr-defined]


async def test_usage_records_the_configured_platform_provider(client, db, use_llm, monkeypatch):
    from app.core.config import get_settings

    monkeypatch.setenv("ASKFOLIO_LLM_PROVIDER", "gemini")
    get_settings.cache_clear()
    use_llm(FakeLLM(["ok"]))
    kb_id = await make_ready_kb(client, db)

    await ask(client, kb_id)

    row = await db["llm_usage"].find_one({})
    assert (row["source"], row["provider"]) == ("platform", "gemini")


def test_light_model_uses_the_same_provider_and_key_with_a_cheaper_model(monkeypatch):
    """入库时的简单活 (切节、建议问题) 用便宜一档的模型; 没设就和平台的模型一样."""
    from app.core.config import get_settings
    from app.llm import build_gateway, get_light_llm, get_llm

    monkeypatch.setenv("ASKFOLIO_LLM_PROVIDER", "gemini")
    monkeypatch.setenv("ASKFOLIO_LLM_MODEL", "gemini-3.6-flash")
    monkeypatch.setenv("ASKFOLIO_LLM_API_KEY", "g-test")
    get_settings.cache_clear()
    build_gateway.cache_clear()
    assert get_light_llm().inner._model == get_llm().inner._model == "gemini-3.6-flash"

    monkeypatch.setenv("ASKFOLIO_LLM_LIGHT_MODEL", "gemini-3.5-flash-lite")
    get_settings.cache_clear()
    light = get_light_llm().inner
    assert light._model == "gemini-3.5-flash-lite"
    assert str(light._client.base_url).startswith("https://generativelanguage.googleapis.com")
