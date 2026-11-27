"""多轮对话 (docs/ideas/agent/learner-agent.md 第 1 项): 追问先改写再检索, 回答带着历史, 旧轮次压缩成摘要.

假模型按系统提示词认出是哪一步: 改写 / 压缩回 JSON, 回答回固定的字.
"""

import json

from app.core.config import get_settings
from app.modules.ask.services import conversation
from tests.ask_helpers import make_ready_kb, parse_sse
from tests.conftest import ALICE, BOB, FakeLLM, as_user

CONV = "conv_0001"


class ChatLLM(FakeLLM):
    def __init__(self, rewrite: str = "What is the default retry count?", fail_condense=False):
        super().__init__([])
        self.rewrite = rewrite
        self.fail_condense = fail_condense
        self.answers = 0

    async def stream(self, *, system, messages, options=None, **kw):
        if system == conversation.CONDENSE_SYSTEM:
            self.chunks = (
                ["not json at all"]
                if self.fail_condense
                else [json.dumps({"question": self.rewrite})]
            )
        elif system == conversation.COMPACT_SYSTEM:
            self.chunks = [json.dumps({"summary": "User is configuring retries."})]
        else:
            self.answers += 1
            self.chunks = [f"Answer {self.answers} [1]."]
        async for event in super().stream(system=system, messages=messages):
            yield event

    def answer_calls(self):
        return [
            m
            for s, m in self.calls
            if s not in (conversation.CONDENSE_SYSTEM, conversation.COMPACT_SYSTEM)
        ]


async def ask(client, kb, question, conv=CONV, user=ALICE):
    body = {"question": question, **({"conversation_id": conv} if conv else {})}
    r = await client.post(f"/knowledge-bases/{kb}/ask", json=body, headers=as_user(user))
    assert r.status_code == 200, r.text
    return parse_sse(r.text)


async def test_first_question_is_not_rewritten(client, db, use_llm) -> None:
    fake = use_llm(ChatLLM())
    kb = await make_ready_kb(client, db)
    events = await ask(client, kb, "What is the retry count?")
    assert dict(events)["sources"].get("query") is None
    [(_, messages)] = fake.calls  # 只有回答一次调用, 没有改写
    assert len(messages) == 1


async def test_follow_up_is_rewritten_and_sees_the_history(client, db, use_llm) -> None:
    fake = use_llm(ChatLLM())
    kb = await make_ready_kb(client, db)
    await ask(client, kb, "How do retries work?")
    events = await ask(client, kb, "And its default?")
    assert dict(events)["sources"]["query"] == "What is the default retry count?"

    last = fake.answer_calls()[-1]
    roles = [m.role for m in last]
    assert roles == ["user", "assistant", "user"]
    assert last[0].content == "How do retries work?"
    assert last[1].content == "Answer 1 ."  # 旧回答里的 [n] 去掉了
    assert "And its default?" in last[2].content  # 回答用的是原话

    row = await db["ask_history"].find_one({"question": "And its default?"})
    assert row["conversation_id"] == CONV
    assert row["search_question"] == "What is the default retry count?"


async def test_without_a_conversation_id_questions_stay_independent(client, db, use_llm) -> None:
    fake = use_llm(ChatLLM())
    kb = await make_ready_kb(client, db)
    await ask(client, kb, "How do retries work?", conv=None)
    await ask(client, kb, "And its default?", conv=None)
    assert all(len(m) == 1 for m in fake.answer_calls())


async def test_a_failed_rewrite_falls_back_to_the_raw_question(client, db, use_llm) -> None:
    use_llm(ChatLLM(fail_condense=True))
    kb = await make_ready_kb(client, db)
    await ask(client, kb, "How do retries work?")
    events = await ask(client, kb, "And its default?")
    assert "done" in [name for name, _ in events]
    assert dict(events)["sources"].get("query") is None


async def test_old_turns_are_compacted_into_a_summary(client, db, use_llm, monkeypatch) -> None:
    monkeypatch.setattr(get_settings(), "free_turns_per_day", 20)
    fake = use_llm(ChatLLM())
    kb = await make_ready_kb(client, db)
    for i in range(conversation.RECENT_TURNS + conversation.COMPACT_EVERY):
        await ask(client, kb, f"Question {i}")
    compactions = [s for s, _ in fake.calls if s == conversation.COMPACT_SYSTEM]
    assert len(compactions) == 0  # 刚好攒够, 下一问才压缩
    await ask(client, kb, "Next one")
    assert len([s for s, _ in fake.calls if s == conversation.COMPACT_SYSTEM]) == 1

    last = fake.answer_calls()[-1]
    assert "<earlier_conversation>" in last[-1].content
    assert "User is configuring retries." in last[-1].content
    # 压缩掉的 3 轮不再原样出现, 最近 3 轮还在
    shown = [m.content for m in last if m.role == "user"][:-1]
    assert shown == [f"Question {i}" for i in range(3, 6)]
    row = await db["ask_history"].find_one({"question": "Next one"})
    assert row["summary_upto"] == 3


async def test_another_users_conversation_is_not_visible(client, db, use_llm) -> None:
    fake = use_llm(ChatLLM())
    kb = await make_ready_kb(client, db)
    await ask(client, kb, "Secret question")
    bobs = await make_ready_kb(client, db, user=BOB)
    await ask(client, bobs, "Hi", user=BOB)  # 同一个会话 id, 不同的人和知识库
    assert len(fake.answer_calls()[-1]) == 1


def test_history_budget_drops_the_oldest_verbatim_turns() -> None:
    # 每个回答截到 1500 字 (约 375 token), 8 轮远超 2000 token 的预算: 只留最近几轮, 最新一轮一定在
    turns = [conversation.Turn(f"q{i}", "word " * 900) for i in range(8)]
    msgs = conversation.messages(conversation.History(turns=turns), "final")
    kept = [m.content for m in msgs if m.role == "user"][:-1]
    assert 1 <= len(kept) < 8 and kept[-1] == "q7"
    assert kept == [f"q{i}" for i in range(8 - len(kept), 8)]  # 丢的是最早的


def test_answer_language_setting_is_off_by_default(monkeypatch) -> None:
    """回答语言的设置先下线: 存过「固定中文」也按提问的语言回答; 打开开关就恢复."""
    from app.modules.ask.services.prompt import build_system_prompt
    from app.modules.settings.schemas import AnswerPreferences

    zh = AnswerPreferences(language="zh")
    assert "language the user writes in" in build_system_prompt(zh)
    assert "Simplified Chinese" not in build_system_prompt(zh)

    monkeypatch.setattr(get_settings(), "answer_language_choice", True)
    assert "Simplified Chinese" in build_system_prompt(zh)
