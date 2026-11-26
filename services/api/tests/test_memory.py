"""学习者记忆 (docs/ideas/agent/learner-agent.md 第 2 项): 后台整理 (写), 放进提示词 (读), 设置页 (看、改、删、开关).

作答和提问直接写进库里 (不走一轮学习): 测的是整理的逻辑, 不是学习链路.
"""

import json
from datetime import UTC, datetime, timedelta

from app.modules.memory import repository as repo
from app.modules.memory import service
from tests.ask_helpers import make_ready_kb, parse_sse
from tests.conftest import ALICE, BOB, FakeLLM, as_user, make_kb

NOW = datetime(2026, 11, 25, 12, 0, tzinfo=UTC)


def ops(add=(), update=(), delete=()) -> FakeLLM:
    return FakeLLM([json.dumps({"add": list(add), "update": list(update), "delete": list(delete)})])


async def activity(db, kb_id: str, user: str = ALICE, wrong: int = 2) -> None:
    for i in range(wrong):
        await db["learn_answers"].insert_one(
            {
                "owner_id": user,
                "kb_id": kb_id,
                "kind": "choice",
                "prompt": f"Discount or coupon first? ({i})",
                "right": False,
                "answered_at": NOW - timedelta(minutes=30),
            }
        )
    await db["ask_history"].insert_one(
        {
            "owner_id": user,
            "kb_id": kb_id,
            "question": "How are coupons stacked?",
            "created_at": NOW - timedelta(minutes=30),
            "deleted": False,
        }
    )


# ----------------------------------------------------------------------------- 写: 整理


async def test_consolidation_reads_activity_and_applies_checked_operations(client, db) -> None:
    kb = await make_kb(client, name="Pricing")
    await activity(db, kb)
    old = await repo.insert(db, ALICE, "goal", "Old goal", None, NOW - timedelta(days=1))
    bobs = await repo.insert(db, BOB, "goal", "Bob's note", None, NOW)
    fake = ops(
        add=[
            {"kind": "weak_point", "kb_id": kb, "text": "Mixes up discount and coupon order"},
            {"kind": "weak_point", "kb_id": "made-up-kb", "text": "ignored: unknown kb"},
            {"kind": "secret", "kb_id": None, "text": "ignored: unknown kind"},
        ],
        update=[
            {"id": old, "text": "Preparing for a pricing interview"},
            {"id": bobs, "text": "x"},
        ],
    )

    assert await service.consolidate(db, fake, ALICE, NOW)
    # 模型看到了作答 (错的标出来)、提问和已有的记忆
    [(_, messages)] = fake.calls
    sent = messages[0].content
    assert "WRONG: Discount or coupon first?" in sent and "asked: How are coupons stacked?" in sent
    assert f'id="{old}"' in sent and "Bob's note" not in sent

    texts = {m.text for m in await repo.list_for(db, ALICE)}
    assert texts == {"Mixes up discount and coupon order", "Preparing for a pricing interview"}
    assert (await repo.list_for(db, BOB))[0].text == "Bob's note"  # 别人的 id 改不动
    assert (await repo.get_settings(db, ALICE)).last_consolidated_at is not None
    # 用量记在后台的「memory」这一步
    assert await db["llm_usage"].count_documents({"step": "memory"}) == 1


async def test_nothing_new_means_no_model_call(client, db) -> None:
    fake = ops()
    assert not await service.consolidate(db, fake, BOB, NOW)  # Bob 没有任何动静
    assert fake.calls == []
    # 两次太近也不调 (「现在整理」连点)
    kb = await make_kb(client)
    await activity(db, kb)
    assert await service.consolidate(db, fake, ALICE, NOW)
    assert not await service.consolidate(db, fake, ALICE, NOW + timedelta(seconds=10))
    assert len(fake.calls) == 1


async def test_turned_off_means_not_written_and_not_used(client, db) -> None:
    kb = await make_kb(client)
    await activity(db, kb)
    await repo.insert(db, ALICE, "preference", "Prefers short explanations", None, NOW)
    await repo.set_enabled(db, ALICE, False)
    fake = ops(add=[{"kind": "goal", "kb_id": None, "text": "x"}])
    assert not await service.consolidate(db, fake, ALICE, NOW)
    assert await service.for_prompt(db, ALICE, kb) == []


async def test_a_bad_model_reply_changes_nothing_and_keeps_the_activity(client, db) -> None:
    kb = await make_kb(client)
    await activity(db, kb)
    assert await service.consolidate(db, FakeLLM(["not json"]), ALICE, NOW)
    assert await repo.list_for(db, ALICE) == []
    # 「整理到哪」没有推进: 下次还会读到这些动静
    assert (await repo.get_settings(db, ALICE)).last_consolidated_at is None


async def test_background_run_only_visits_people_with_new_activity(client, db) -> None:
    kb = await make_kb(client)
    await activity(db, kb)
    fake = ops()
    assert await service.consolidate_due(db, fake, NOW) == 1  # 只有 Alice 有动静


# ----------------------------------------------------------------------------- 读


async def test_for_prompt_takes_this_kb_and_global_notes_and_marks_them_used(client, db) -> None:
    kb = await make_kb(client, name="A")
    other = await make_kb(client, name="B")
    now = datetime.now(UTC)
    await repo.insert(db, ALICE, "weak_point", "Confuses A and B", kb, now)
    await repo.insert(db, ALICE, "preference", "Likes examples first", None, now)
    await repo.insert(db, ALICE, "goal", "About the other kb", other, now)
    await repo.insert(db, ALICE, "goal", "Very old note", None, now - timedelta(days=90))

    notes = await service.for_prompt(db, ALICE, kb)
    assert sorted(notes) == ["(preference) Likes examples first", "(weak point) Confuses A and B"]
    used = await db["memories"].count_documents({"uses": 1})
    assert used == 2


async def test_ask_puts_the_notes_in_front_of_the_question(client, db, use_llm) -> None:
    fake = use_llm(FakeLLM(["Ok."]))
    kb = await make_ready_kb(client, db)
    await repo.insert(db, ALICE, "preference", "Likes examples first", None, datetime.now(UTC))
    r = await client.post(
        f"/knowledge-bases/{kb}/ask", json={"question": "hi"}, headers=as_user(ALICE)
    )
    assert "done" in [name for name, _ in parse_sse(r.text)]
    [(system, messages)] = fake.calls
    assert "<about_the_user>" in system  # 规则: 只用来调整讲法
    assert "<about_the_user>\n- (preference) Likes examples first" in messages[-1].content


# ----------------------------------------------------------------------------- 设置页


async def test_the_user_can_see_edit_delete_and_turn_off(client, db) -> None:
    me = as_user(ALICE)
    a = await repo.insert(db, ALICE, "goal", "Preparing for CET-6", None, NOW)
    b = await repo.insert(db, ALICE, "weak_point", "Mixes up tenses", None, NOW)
    items = (await client.get("/me/memories", headers=me)).json()["data"]
    assert {m["text"] for m in items} == {"Preparing for CET-6", "Mixes up tenses"}

    assert (
        await client.patch(f"/me/memories/{a}", json={"text": "CET-6 in June"}, headers=me)
    ).status_code == 204
    assert (await client.delete(f"/me/memories/{b}", headers=me)).status_code == 204
    # 别人删不了我的
    await client.delete(f"/me/memories/{a}", headers=as_user(BOB))
    items = (await client.get("/me/memories", headers=me)).json()["data"]
    assert [m["text"] for m in items] == ["CET-6 in June"]

    r = await client.put("/me/memory-settings", json={"enabled": False}, headers=me)
    assert r.json()["data"]["enabled"] is False
    assert (await client.delete("/me/memories", headers=me)).status_code == 204
    assert (await client.get("/me/memories", headers=me)).json()["data"] == []


async def test_consolidate_now_from_the_settings_page(client, db, use_llm) -> None:
    kb = await make_kb(client)
    await activity(db, kb)
    use_llm(ops(add=[{"kind": "weak_point", "kb_id": kb, "text": "Coupon order"}]))
    r = await client.post("/me/memories/consolidate", headers=as_user(ALICE))
    assert [m["text"] for m in r.json()["data"]] == ["Coupon order"]


async def test_deleting_a_kb_deletes_its_notes_but_keeps_global_ones(client, db) -> None:
    kb = await make_kb(client)
    await repo.insert(db, ALICE, "weak_point", "About this kb", kb, NOW)
    await repo.insert(db, ALICE, "preference", "Global", None, NOW)
    await client.delete(f"/knowledge-bases/{kb}", headers=as_user(ALICE))
    assert [m.text for m in await repo.list_for(db, ALICE)] == ["Global"]


def test_the_adaptive_coach_sees_the_notes() -> None:
    from app.modules.learn.graph import prompts

    message = prompts.coach_message([], 3, ["(weak point) Confuses A and B"])
    assert message.startswith("<learner_notes>") and "- (weak point) Confuses A and B" in message
    assert "<learner_notes>" not in prompts.coach_message([], 3)  # 没有记忆时不加这一块
