"""回答偏好, 模型参数, 用量: 存得住, 提问时真的用上, 免费回答有长度上限."""

from app.core.config import get_settings
from app.modules.ask.services.prompt import SYSTEM_PROMPT, generation_options
from app.modules.settings.schemas import AnswerPreferences, GenerationSettings
from tests.ask_helpers import ask, make_ready_kb
from tests.conftest import ALICE, BOB, FakeLLM, as_user

H = as_user(ALICE)


async def settings(client, user: str = ALICE):
    return (await client.get("/me/llm-settings", headers=as_user(user))).json()["data"]


async def test_defaults(client, use_llm):
    use_llm(FakeLLM(["ok"]))
    data = await settings(client)
    assert data["answer"] == {"language": "auto", "length": "balanced"}
    assert data["generation"] == {"temperature": None, "max_output_tokens": None}
    assert data["free_turns"]["max_output_tokens"] == get_settings().free_max_output_tokens


async def test_update_saves_only_what_was_sent(client, use_llm):
    use_llm(FakeLLM(["ok"]))
    r = await client.patch(
        "/me/llm-settings",
        json={"answer": {"language": "zh", "length": "detailed"}},
        headers=H,
    )
    assert r.status_code == 200
    r = await client.patch(
        "/me/llm-settings",
        json={"generation": {"temperature": 0.3, "max_output_tokens": 2000}},
        headers=H,
    )
    data = r.json()["data"]
    # 第二次只改了 generation, 第一次改的 answer 还在
    assert data["answer"] == {"language": "zh", "length": "detailed"}
    assert data["generation"] == {"temperature": 0.3, "max_output_tokens": 2000}
    # 别人看不到
    assert (await settings(client, BOB))["answer"]["language"] == "auto"


async def test_out_of_range_values_are_rejected(client):
    for generation in ({"temperature": 1.5}, {"max_output_tokens": 10}):
        r = await client.patch("/me/llm-settings", json={"generation": generation}, headers=H)
        assert r.status_code == 422
        assert r.json()["code"] == 4220001


async def test_ask_uses_the_preferences(client, db, use_llm, monkeypatch):
    # 回答语言的设置默认关着 (只支持英文), 这里打开开关测「固定中文」还能生效
    monkeypatch.setattr(get_settings(), "answer_language_choice", True)
    fake = use_llm(FakeLLM(["好"]))
    await client.patch(
        "/me/llm-settings",
        json={
            "answer": {"language": "zh", "length": "concise"},
            "generation": {"temperature": 0.2, "max_output_tokens": 8000},
        },
        headers=H,
    )
    kb_id = await make_ready_kb(client, db)
    await ask(client, kb_id, "what?")

    system, _ = fake.calls[0]
    # 固定部分在前 (以后的 prompt caching 靠它), 偏好追加在后面
    assert system.startswith(SYSTEM_PROMPT)
    assert "Simplified Chinese" in system and "short" in system
    # 免费回答: 用户要 8000, 平台上限是 4000
    assert fake.options[0].temperature == 0.2
    assert fake.options[0].max_tokens == get_settings().free_max_output_tokens


def test_free_answers_are_capped_but_own_key_is_not():
    cap = get_settings().free_max_output_tokens
    # 没设: 免费回答也按上限给, 不落到网关的默认值 (可能很大)
    def limit(max_output_tokens: int | None, source: str) -> int | None:
        settings = GenerationSettings(max_output_tokens=max_output_tokens)
        return generation_options(settings, source).max_tokens  # type: ignore[arg-type]

    assert limit(None, "platform") == cap
    assert limit(1000, "platform") == 1000
    assert limit(8000, "platform") == cap
    # 自己的 key: 用户说多少就是多少, 没设就不传
    assert limit(8000, "user") == 8000
    assert limit(None, "user") is None


def test_language_rule_changes_with_the_preference(monkeypatch):
    from app.modules.ask.services.prompt import build_system_prompt

    monkeypatch.setattr(get_settings(), "answer_language_choice", True)  # 默认关着, 见 config.py

    assert "language the user writes in" in build_system_prompt(AnswerPreferences())
    assert "Always reply in English" in build_system_prompt(AnswerPreferences(language="en"))


async def test_usage_counts_this_months_answers(client, db, use_llm):
    use_llm(FakeLLM(["a", "b"]))
    kb_id = await make_ready_kb(client, db)
    for _ in range(2):
        await ask(client, kb_id, "q?")

    data = (await client.get("/me/usage", headers=H)).json()["data"]
    # FakeLLM 每次记 12 个输入 token, 3 个输出 token
    assert data["free"] == {"answers": 2, "input_tokens": 24, "output_tokens": 6}
    assert data["own_key"] == {"answers": 0, "input_tokens": 0, "output_tokens": 0}
    # 只算自己的
    other = (await client.get("/me/usage", headers=as_user(BOB))).json()["data"]
    assert other["free"]["answers"] == 0
