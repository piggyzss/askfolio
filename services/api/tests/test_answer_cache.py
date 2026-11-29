"""回答缓存 (ask/services/answer_cache.py): 发给模型的输入一字不差时, 直接复用上一次的回答."""

import pytest
from app.core.config import get_settings
from app.llm import Completion, TextDelta
from tests.ask_helpers import ask, make_ready_kb, parse_sse
from tests.conftest import FakeLLM


@pytest.fixture
def cache_on(monkeypatch):
    monkeypatch.setattr(get_settings(), "answer_cache_seconds", 3600)


def answer(body: str) -> str:
    return "".join(str(d["text"]) for name, d in parse_sse(body) if name == "delta")


async def test_same_question_is_answered_from_cache_without_calling_the_model(
    client, db, use_llm, cache_on
):
    kb_id = await make_ready_kb(client, db)
    fake = use_llm(FakeLLM(["Deploy ", "with railway."]))

    first = await ask(client, kb_id, "how do I deploy?")
    second = await ask(client, kb_id, "how do I deploy?")

    assert len(fake.calls) == 1  # 第二次没调模型
    assert answer(second.text) == answer(first.text) == "Deploy with railway."
    # 照常记历史和用量; 这次的用量是 0 个 token (没花钱)
    assert await db["ask_history"].count_documents({}) == 2
    usage = [row async for row in db["llm_usage"].find({}).sort("_id", 1)]
    assert [(u["input_tokens"], u["output_tokens"]) for u in usage][1] == (0, 0)


async def test_a_different_question_or_a_cut_off_answer_is_not_reused(
    client, db, use_llm, cache_on
):
    kb_id = await make_ready_kb(client, db)
    fake = use_llm(FakeLLM(["Hi."]))
    await ask(client, kb_id, "one")
    await ask(client, kb_id, "two")  # 输入不一样: 调模型
    assert len(fake.calls) == 2

    class CutOff(FakeLLM):
        async def stream(self, *, system, messages, options=None):
            self.calls.append((system, messages))
            yield TextDelta("half")
            yield Completion(model="m", stop_reason="max_tokens", input_tokens=1, output_tokens=1)

    cut = use_llm(CutOff([]))
    await ask(client, kb_id, "three")
    await ask(client, kb_id, "three")  # 上一次被截断了: 不存, 照样调模型
    assert len(cut.calls) == 2


async def test_off_when_seconds_is_zero(client, db, use_llm):
    kb_id = await make_ready_kb(client, db)
    fake = use_llm(FakeLLM(["Hi."]))
    await ask(client, kb_id, "same")
    await ask(client, kb_id, "same")
    assert len(fake.calls) == 2
