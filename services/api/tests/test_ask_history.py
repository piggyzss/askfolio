"""问答历史: 什么时候记, 记什么, 谁能看, 怎么翻页."""

import asyncio
from collections.abc import AsyncIterator, Sequence

from app.llm import DEFAULT_OPTIONS, ChatMessage, GenerationOptions, StreamEvent, TextDelta
from app.modules.ask.services import ask as ask_service
from bson import ObjectId
from tests.ask_helpers import ask, make_ready_kb
from tests.conftest import ALICE, BOB, FakeLLM, as_user, code


async def history(client, kb_id: str, user: str = ALICE, **params):
    return await client.get(
        f"/knowledge-bases/{kb_id}/history", params=params, headers=as_user(user)
    )


async def test_completed_answer_is_recorded_with_its_usage(client, db, use_llm):
    use_llm(FakeLLM(["Hel", "lo"]))
    kb_id = await make_ready_kb(client, db)

    await ask(client, kb_id, "hi?")

    page = (await history(client, kb_id)).json()["data"]
    assert page["total"] == 1
    item = page["items"][0]
    assert (item["question"], item["answer"], item["status"], item["model"]) == (
        "hi?",
        "Hello",
        "completed",
        "fake-model",
    )
    # token 数不重复存, 按 usage_id 去账本里查
    raw = await db["ask_history"].find_one({"_id": ObjectId(item["id"])})
    usage = await db["llm_usage"].find_one({"_id": ObjectId(raw["usage_id"])})
    assert usage["output_tokens"] == 3


async def test_failure_mid_stream_is_not_recorded(client, db, use_llm):
    use_llm(FakeLLM(["a", "b", "c"], fail_at=2))
    kb_id = await make_ready_kb(client, db)

    await ask(client, kb_id)

    assert (await history(client, kb_id)).json()["data"]["total"] == 0


class SlowLLM:
    """吐出一段文字后就一直等: 模拟用户在回答生成到一半时点了停止."""

    async def stream(
        self,
        *,
        system: str,
        messages: Sequence[ChatMessage],
        options: GenerationOptions = DEFAULT_OPTIONS,
    ) -> AsyncIterator[StreamEvent]:
        yield TextDelta("Half an ")
        yield TextDelta("answer")
        await asyncio.Event().wait()
        yield TextDelta("never sent")


async def test_stopped_answer_keeps_the_part_already_generated(client, db, use_llm):
    """用户点停止 = 前端断开连接, 服务端这个生成器被取消. 已经生成的部分照样存下来."""
    kb_id = await make_ready_kb(client, db)
    events = await ask_service.start_answer(db, SlowLLM(), None, ALICE, kb_id, "long one?")
    received: list[StreamEvent] = []

    async def consume() -> None:
        async for ev in events:
            received.append(ev)

    task = asyncio.create_task(consume())
    while len(received) < 2:
        await asyncio.sleep(0)
    task.cancel()
    await asyncio.gather(task, return_exceptions=True)

    item = (await history(client, kb_id)).json()["data"]["items"][0]
    assert (item["answer"], item["status"]) == ("Half an answer", "stopped")


async def test_newest_first_and_pages_with_before(client, db, use_llm):
    use_llm(FakeLLM(["ok"]))
    kb_id = await make_ready_kb(client, db)
    for q in ("one", "two", "three"):
        await ask(client, kb_id, q)

    first = (await history(client, kb_id, limit=2)).json()["data"]
    assert [i["question"] for i in first["items"]] == ["three", "two"]
    assert first["total"] == 3

    older = (await history(client, kb_id, limit=2, before=first["items"][-1]["id"])).json()
    assert [i["question"] for i in older["data"]["items"]] == ["one"]


async def test_only_the_owner_can_read_history(client, db, use_llm):
    use_llm(FakeLLM(["ok"]))
    kb_id = await make_ready_kb(client, db)
    await client.patch(
        f"/knowledge-bases/{kb_id}", json={"visibility": "public"}, headers=as_user(ALICE)
    )
    await ask(client, kb_id)

    # 公开知识库的访客能看文档, 但问答是主人自己的
    assert await code(history(client, kb_id, BOB)) == 404


async def test_deleting_the_kb_deletes_its_history(client, db, use_llm):
    use_llm(FakeLLM(["ok"]))
    kb_id = await make_ready_kb(client, db)
    await ask(client, kb_id)

    await client.delete(f"/knowledge-bases/{kb_id}", headers=as_user(ALICE))

    assert await code(history(client, kb_id)) == 404
    raw = await db["ask_history"].find_one({"kb_id": kb_id})
    assert raw["deleted"] is True
