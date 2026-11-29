"""学习接口: 开一轮 → 停在第 1 题 → 交答案 (追问) → 下一题 → 收获. 存档器用真的 MongoDB (测试库).

出题, 批改用假的 (FakeWriter, FakeGrader); 平台的模型是一个占位对象 (假的出题批改不会调它),
它只决定 "有平台 key", 所以开一轮会扣学习的免费额度.

"进程重启后还能接着答" 的模拟: 换一个全新的存档器实例 (新的客户端, 内存里什么都没有),
只靠 MongoDB 里的存档读回同一轮.
"""

import logging
from collections.abc import Iterator
from datetime import UTC, datetime
from typing import Any

import pytest
from app.core.errors import ErrorCode, LearnGenerationError
from app.main import app
from app.modules.learn.graph import checkpoint
from app.modules.learn.rounds.router import get_learning
from app.modules.learn.rounds.services import rest
from app.modules.learn.rounds.services.setup import Learning
from tests.conftest import ALICE, BOB, FakeLLM, as_user, make_kb, upload
from tests.learn_fakes import (
    PLATFORM,
    FakeGrader,
    FakeSource,
    FakeTutor,
    FakeWriter,
    open_saver,
    passage,
)


@pytest.fixture
def learn(client) -> Iterator[dict[str, Any]]:
    deps: dict[str, Any] = {
        "source": FakeSource([passage("s1"), passage("s2")]),
        "writer": FakeWriter(),
        "grader": FakeGrader(),
        "saver": open_saver(),
    }

    def learning() -> Learning:
        return Learning(
            checkpointer=deps["saver"],
            platform=PLATFORM,
            factory=lambda *args: PLATFORM,
            passages=lambda db, owner_id: deps["source"],
            tutor=lambda gateway, on_usage: FakeTutor(deps["writer"], deps["grader"], on_usage),
        )

    app.dependency_overrides[get_learning] = learning
    yield deps
    app.dependency_overrides.pop(get_learning, None)
    deps["saver"].client.close()


async def start(client, kb_id: str, user: str = ALICE, preference: str = "quick"):
    r = await client.post(
        f"/knowledge-bases/{kb_id}/learn/rounds",
        json={"preference": preference},
        headers=as_user(user),
    )
    await rest.drain()  # 开局只写两道, 其余的在后台写: 等它写完, 后面的断言才确定
    return r


async def answer(
    client, round_id: str, index: int, value: str, user: str = ALICE, follow_up: bool = False
):
    return await client.post(
        f"/learn/rounds/{round_id}/answer",
        json={"index": index, "answer": value, "follow_up": follow_up},
        headers=as_user(user),
    )


async def current(client, round_id: str) -> dict[str, Any]:
    r = await client.get(f"/learn/rounds/{round_id}", headers=as_user(ALICE))
    return r.json()["data"]


async def test_a_round_from_start_to_summary(client, db, learn) -> None:
    kb_id = await make_kb(client)
    r = await start(client, kb_id)
    assert r.status_code == 201
    first = r.json()["data"]
    assert first["status"] == "in_progress"
    assert (first["index"], first["total"]) == (0, 10)
    assert first["feedback"] is None
    assert first["follow_up"] is None
    # 题目里没有答案和讲解: 交了才给 (闪卡的背面除外)
    assert first["question"]["back"] is None
    assert first["question"]["sources"] == []
    assert "answer" not in first["question"] and "explanation" not in first["question"]

    r = await answer(client, first["id"], 0, "1")
    after_one = r.json()["data"]
    assert after_one["index"] == 1
    assert after_one["feedback"]["right"] is True
    assert after_one["feedback"]["correct_answer"] == 1
    assert after_one["feedback"]["sources"][0]["name"] == "handbook.md"
    assert after_one["question"]["id"] == "q1"

    # 后面 9 题: 再对 6 道, 错 3 道
    for i, value in enumerate(["1"] * 6 + ["0"] * 3, start=1):
        r = await answer(client, first["id"], i, value)
        assert r.status_code == 200
    done = r.json()["data"]
    assert done["status"] == "finished"
    assert done["question"] is None
    assert done["summary"]["right"] == 7
    assert [item["question"]["id"] for item in done["summary"]["review"]] == ["q7", "q8", "q9"]
    card = await db.learn_rounds.find_one({"_id": first["id"]})
    assert (card["status"], card["waiting"], card["llm_source"]) == ("finished", None, "platform")
    # 状态真的存在 MongoDB 里
    assert await db.learn_checkpoints.count_documents({"thread_id": first["id"]}) > 0


async def test_explain_round_with_one_follow_up(client, learn) -> None:
    learn["grader"].verdicts = ["missing", "right"]
    kb_id = await make_kb(client)
    round_id = (await start(client, kb_id, preference="explain")).json()["data"]["id"]

    # 漏了要点: 还是第 0 题, 多了一句追问, 先告诉用户讲到了什么
    view = (await answer(client, round_id, 0, "only A")).json()["data"]
    assert view["index"] == 0
    assert view["follow_up"] == {
        "question": "What about point B?",
        "covered": "point A",
        "missing": "point B",
    }
    # 正在等的是追问: 当成新的一次作答交 (follow_up=false) 会被拒
    r = await answer(client, round_id, 0, "only A")
    assert r.status_code == 409
    assert r.json()["details"] == {"index": 0, "follow_up": True}

    view = (await answer(client, round_id, 0, "and B", follow_up=True)).json()["data"]
    assert view["index"] == 1
    assert view["follow_up"] is None
    feedback = view["feedback"]
    assert (feedback["right"], feedback["followed_up"]) == (True, True)
    assert feedback["correct_answer"] == "point A; point B"  # 要点
    assert feedback["answer"] == "only A\n\nand B"


async def test_a_failed_grading_can_be_retried(client, learn, caplog) -> None:
    class FlakyGrader(FakeGrader):
        async def grade_explanation(self, question, passages, answer):
            if not self.graded:
                self.graded.append("boom")
                raise LearnGenerationError("model reply is not valid JSON")
            return await super().grade_explanation(question, passages, answer)

    learn["grader"] = FlakyGrader()
    kb_id = await make_kb(client)
    round_id = (await start(client, kb_id, preference="explain")).json()["data"]["id"]

    with caplog.at_level(logging.WARNING):
        r = await answer(client, round_id, 0, "first try")
    assert r.status_code == 502
    assert r.json()["retryable"] is True
    # 依赖出错导致的 5xx 都记一条 (故障演练发现: 以前批改失败时日志里什么都没有)
    assert "L0001" in caplog.text and f"/learn/rounds/{round_id}/answer" in caplog.text
    # 还停在第 0 题, 可以再交 (这次的答案会替换掉上次的)
    assert (await current(client, round_id))["index"] == 0
    view = (await answer(client, round_id, 0, "second try")).json()["data"]
    assert view["index"] == 1
    assert view["feedback"]["answer"] == "second try"


async def test_the_rest_of_the_round_is_written_in_the_background(client, db, learn) -> None:
    kb_id = await make_kb(client)
    r = await start(client, kb_id)
    round_id = r.json()["data"]["id"]
    # 开局只写了两道, 其余的写在索引卡上 (别的实例也取得到)
    assert [len(p) for p in learn["writer"].plans] == [2, 8]
    card = await db.learn_rounds.find_one({"_id": round_id})
    assert [q["id"] for q in card["rest"]] == [f"q{i}" for i in range(2, 10)]
    for i in range(3):
        view = (await answer(client, round_id, i, "1")).json()["data"]
    assert view["question"]["id"] == "q3"
    assert len(learn["writer"].plans) == 2  # 轮到第 3 题时取的是后台写好的, 没有再调模型


async def test_if_the_background_writing_fails_the_rest_is_written_when_needed(
    client, learn
) -> None:
    class FailingOnce(FakeWriter):
        async def write_batch(self, plan, learner="", avoid=()):
            if len(self.plans) == 1:  # 第二次 (后台那次) 失败
                self.plans.append(list(plan))
                raise LearnGenerationError("model said nonsense")
            return await super().write_batch(plan, learner, avoid)

    learn["writer"] = FailingOnce()
    kb_id = await make_kb(client)
    round_id = (await start(client, kb_id)).json()["data"]["id"]
    for i in range(2):
        view = (await answer(client, round_id, i, "1")).json()["data"]
    assert view["question"]["id"] == "q2"  # 当场写了其余的题, 这一轮照常往下
    assert len(learn["writer"].plans) == 3


async def test_the_round_survives_a_restart(client, learn) -> None:
    kb_id = await make_kb(client)
    round_id = (await start(client, kb_id)).json()["data"]["id"]
    await answer(client, round_id, 0, "1")

    # "重启": 新的存档器实例, 只能从 MongoDB 读回
    learn["saver"].client.close()
    learn["saver"] = open_saver()

    view = await current(client, round_id)
    assert view["index"] == 1
    assert view["question"]["id"] == "q1"
    r = await answer(client, round_id, 1, "1")
    assert r.json()["data"]["index"] == 2
    # 出题只有开局的两次 (前两道 + 后台写的其余几道), 重启以后没有再写
    assert len(learn["writer"].plans) == 2


async def test_answering_the_same_question_twice_is_rejected(client, learn) -> None:
    kb_id = await make_kb(client)
    round_id = (await start(client, kb_id)).json()["data"]["id"]
    assert (await answer(client, round_id, 0, "1")).status_code == 200
    # 连点两下: 第二次还是第 0 题
    r = await answer(client, round_id, 0, "1")
    assert r.status_code == 409
    assert r.json()["code"] == ErrorCode.ROUND_ANSWER_CONFLICT
    assert r.json()["details"] == {"index": 1, "follow_up": False}  # 现在在等第 1 题
    # 状态没被推进
    assert (await current(client, round_id))["index"] == 1


async def test_a_finished_round_takes_no_more_answers(client, learn) -> None:
    kb_id = await make_kb(client)
    round_id = (await start(client, kb_id)).json()["data"]["id"]
    for i in range(10):
        await answer(client, round_id, i, "1")
    r = await answer(client, round_id, 10, "1")
    assert r.status_code == 409
    assert r.json()["details"]["index"] is None


async def test_rounds_belong_to_their_owner(client, learn) -> None:
    kb_id = await make_kb(client, visibility="public")
    round_id = (await start(client, kb_id)).json()["data"]["id"]
    # 别人看不到, 也答不了 (和不存在一样)
    assert (await client.get(f"/learn/rounds/{round_id}", headers=as_user(BOB))).status_code == 404
    assert (await answer(client, round_id, 0, "1", user=BOB)).status_code == 404
    # 但别人可以在公开的知识库上开自己的一轮
    assert (await start(client, kb_id, user=BOB)).status_code == 201


async def test_no_round_on_someone_elses_private_kb(client, learn) -> None:
    kb_id = await make_kb(client)
    assert (await start(client, kb_id, user=BOB)).status_code == 404


async def test_free_learning_rounds_per_day(client, learn) -> None:
    kb_id = await make_kb(client)
    for _ in range(3):
        assert (await start(client, kb_id)).status_code == 201
    r = await start(client, kb_id)
    assert r.status_code == 429
    assert r.json()["code"] == ErrorCode.LEARN_ROUNDS_EXHAUSTED
    assert r.json()["details"]["limit"] == 3


async def test_a_round_that_fails_to_start_is_not_charged(client, learn) -> None:
    learn["source"] = FakeSource([])  # 没有原文: 开不了
    kb_id = await make_kb(client)
    for _ in range(4):  # 比每天的免费轮数多: 失败的不算
        r = await start(client, kb_id)
        assert r.status_code == 409
        assert r.json()["code"] == ErrorCode.NOTHING_TO_LEARN
    learn["source"] = FakeSource([passage("s1")])
    assert (await start(client, kb_id)).status_code == 201


async def test_no_model_configured(client, learn) -> None:
    app.dependency_overrides.pop(get_learning)
    app.dependency_overrides[checkpoint.get_checkpointer] = lambda: learn["saver"]
    try:
        kb_id = await make_kb(client)
        r = await start(client, kb_id)
    finally:
        app.dependency_overrides.pop(checkpoint.get_checkpointer, None)
    # 测试里平台没配 key, 用户也没填自己的 key
    assert r.status_code == 503
    assert r.json()["code"] == ErrorCode.LLM_NOT_CONFIGURED


# ----------------------------------------------------------------------------- 出错, 中断, 滥用


async def test_a_round_stuck_busy_can_be_answered_after_the_claim_expires(
    client, db, learn
) -> None:
    # 进程在处理答案的中途重启: 索引卡停在 busy. 认领过期后可以重新交, 不会永远卡住
    kb_id = await make_kb(client)
    round_id = (await start(client, kb_id)).json()["data"]["id"]
    await db.learn_rounds.update_one(
        {"_id": round_id},
        {"$set": {"waiting": "busy", "busy_until": datetime(2000, 1, 1, tzinfo=UTC)}},
    )
    r = await answer(client, round_id, 0, "1")
    assert r.status_code == 200
    assert r.json()["data"]["index"] == 1


async def test_a_reclaimed_step_is_checked_against_the_checkpoint(client, db, learn) -> None:
    # 认领过期后交上来的是旧的一步 (第 0 题), 但存档已经在第 1 题: 拒绝, 不把答案用到第 1 题上
    kb_id = await make_kb(client)
    round_id = (await start(client, kb_id)).json()["data"]["id"]
    await answer(client, round_id, 0, "1")
    await db.learn_rounds.update_one(
        {"_id": round_id},
        {"$set": {"waiting": "busy", "busy_until": datetime(2000, 1, 1, tzinfo=UTC)}},
    )
    r = await answer(client, round_id, 0, "1")
    assert r.status_code == 409
    assert r.json()["details"] == {"index": 1, "follow_up": False}
    card = await db.learn_rounds.find_one({"_id": round_id})
    assert card["waiting"] == "1"  # 按存档写回了真正在等的那一步
    assert (await current(client, round_id))["index"] == 1


async def test_a_failed_start_after_calling_the_model_is_charged(client, learn) -> None:
    # 模型已经调了 (出的题数不对): 不退额度, 否则可以一直让出题失败来白调模型
    learn["writer"] = FakeWriter(drop=1)
    kb_id = await make_kb(client)
    for _ in range(3):
        assert (await start(client, kb_id)).status_code == 502
    learn["writer"] = FakeWriter()
    assert (await start(client, kb_id)).status_code == 429


async def test_each_round_has_a_model_call_limit(client, db, learn) -> None:
    kb_id = await make_kb(client)
    round_id = (await start(client, kb_id, preference="explain")).json()["data"]["id"]
    # 出题两次: 开局的两道 + 后台写的其余几道
    assert (await db.learn_rounds.find_one({"_id": round_id}))["llm_calls"] == 2
    await answer(client, round_id, 0, "A and B")
    assert (await db.learn_rounds.find_one({"_id": round_id}))["llm_calls"] == 3  # + 批改
    await db.learn_rounds.update_one({"_id": round_id}, {"$set": {"llm_calls": 40}})
    r = await answer(client, round_id, 1, "A and B")
    assert r.status_code == 429
    assert r.json()["code"] == ErrorCode.ROUND_CALL_LIMIT


async def test_an_expired_round_is_404_not_500(client, db, learn) -> None:
    kb_id = await make_kb(client)
    round_id = (await start(client, kb_id)).json()["data"]["id"]
    await db.learn_checkpoints.delete_many({"thread_id": round_id})  # 存档过期了, 索引卡还在
    await db.learn_checkpoint_writes.delete_many({"thread_id": round_id})
    r = await answer(client, round_id, 0, "1")
    assert r.status_code == 404
    assert r.json()["code"] == ErrorCode.ROUND_NOT_FOUND


async def test_deleting_the_knowledge_base_deletes_its_rounds(client, db, learn) -> None:
    kb_id = await make_kb(client, visibility="public")
    mine = (await start(client, kb_id)).json()["data"]["id"]
    bobs = (await start(client, kb_id, user=BOB)).json()["data"]["id"]
    assert (
        await client.delete(f"/knowledge-bases/{kb_id}", headers=as_user(ALICE))
    ).status_code == 204
    for round_id in (mine, bobs):
        assert await db.learn_rounds.count_documents({"_id": round_id}) == 0
        assert await db.learn_checkpoints.count_documents({"thread_id": round_id}) == 0


async def test_a_kb_made_private_hides_other_peoples_rounds(client, learn) -> None:
    kb_id = await make_kb(client, visibility="public")
    bobs = (await start(client, kb_id, user=BOB)).json()["data"]["id"]
    r = await client.patch(
        f"/knowledge-bases/{kb_id}", json={"visibility": "private"}, headers=as_user(ALICE)
    )
    assert r.status_code == 200
    assert (await client.get(f"/learn/rounds/{bobs}", headers=as_user(BOB))).status_code == 404


async def test_deleting_a_document_deletes_rounds_that_used_it(client, db, learn) -> None:
    kb_id = await make_kb(client)
    doc_id = (await upload(client, kb_id, "a.md", b"# hello")).json()["data"]["id"]
    learn["source"] = FakeSource([passage(f"{doc_id}:0")])
    round_id = (await start(client, kb_id)).json()["data"]["id"]
    assert (await db.learn_rounds.find_one({"_id": round_id}))["doc_ids"] == [doc_id]
    assert (await client.delete(f"/documents/{doc_id}", headers=as_user(ALICE))).status_code == 204
    assert await db.learn_rounds.count_documents({"_id": round_id}) == 0


# ----------------------------------------------------------------------------- 作答记录, 总览, 章节


async def test_cards_come_with_their_back(client, learn) -> None:
    kb_id = await make_kb(client)
    question = (await start(client, kb_id, preference="cards")).json()["data"]["question"]
    assert question["kind"] == "card"
    assert question["back"] == "point A; point B"  # 闪卡自评, 背面随题给
    assert question["sources"][0]["name"] == "handbook.md"


async def test_skipping_an_explanation_costs_no_model_call(client, db, learn) -> None:
    kb_id = await make_kb(client)
    round_id = (await start(client, kb_id, preference="explain")).json()["data"]["id"]
    view = (await answer(client, round_id, 0, "")).json()["data"]
    assert view["feedback"]["right"] is False
    assert learn["grader"].graded == []  # 没调批改
    assert (await db.learn_rounds.find_one({"_id": round_id}))["llm_calls"] == 2  # 只有出题 (两批)


async def test_answers_are_recorded_per_section(client, db, learn) -> None:
    kb_id = await make_kb(client)
    round_id = (await start(client, kb_id)).json()["data"]["id"]
    await answer(client, round_id, 0, "1")
    await answer(client, round_id, 1, "0")
    rows = await db.learn_answers.find({"round_id": round_id}).sort("answered_at", 1).to_list(None)
    assert [(r["section_id"], r["right"]) for r in rows] == [("s1", True), ("s2", False)]
    assert rows[0]["owner_id"] == ALICE and rows[0]["prompt"].startswith("Question 0")
    assert (await db.learn_rounds.find_one({"_id": round_id}))["recorded"] == 2
    # 每道答过的题变成一张复习卡片 (FSRS): 答错的 1 分钟后到期, 答对的 10 分钟后
    cards = await db.review_cards.find({"round_id": round_id}).sort("question_id", 1).to_list(None)
    assert [c["lapses"] for c in cards] == [0, 1]
    assert cards[1]["due"] < cards[0]["due"]
    assert cards[0]["choices"] and cards[0]["answer"] == 1  # 题目完整存下 (存档会过期)


@pytest.fixture
def real_wiring(client) -> Iterator[None]:
    """只装真的 MongoDB 存档器 (测试里不跑 lifespan), 其余走真的接线 (get_learning)"""
    saver = open_saver()
    app.dependency_overrides[checkpoint.get_checkpointer] = lambda: saver
    yield
    app.dependency_overrides.pop(checkpoint.get_checkpointer, None)
    saver.client.close()


async def demo_kb(client, db) -> str:
    """真的上传一份文档, 跑完索引 (切节), 给演示版出题用"""
    from tests.conftest import run_worker

    kb_id = await make_kb(client, user=DEMO)
    text = "# Guide\n\n" + "".join(
        f"## Topic {i}\n\nTopic {i} is explained here in one clear sentence. "
        + "More words. " * 40
        + "\n\n"
        for i in range(3)
    )
    r = await upload(client, kb_id, "guide.md", text.encode(), user=DEMO)
    assert r.status_code == 201
    assert await run_worker(db)
    return kb_id


DEMO = "github:e2e-user"  # 开发环境里用演示版出题批改的用户 (config.learn_demo_users)


async def test_overview_and_section_detail_follow_the_answers(client, db, real_wiring) -> None:
    # 不装假的 Learning: 走真的接线, 演示版出题批改 (不调模型)
    kb_id = await demo_kb(client, db)
    overview = (await client.get(f"/knowledge-bases/{kb_id}/learn", headers=as_user(DEMO))).json()[
        "data"
    ]
    [doc] = overview["documents"]
    assert doc["title"] == "guide"
    assert [s["title"] for s in doc["sections"]] == ["Topic 0", "Topic 1", "Topic 2"]
    assert {s["state"] for s in doc["sections"]} == {"new"}
    assert overview["unfinished"] is None

    section = doc["sections"][0]["id"]
    r = await client.post(
        f"/knowledge-bases/{kb_id}/learn/rounds",
        json={"level": "section", "section_id": section},
        headers=as_user(DEMO),
    )
    first = r.json()["data"]
    assert first["question"]["prompt"] == "Which of these comes from “Topic 0”?"
    point = "Topic 0 is explained here in one clear sentence."
    right = first["question"]["choices"].index(point)
    graded = (await answer(client, first["id"], 0, str(right), user=DEMO)).json()["data"]
    # 出处带着这一句在文档里的位置 (点开文档抽屉高亮它): 按位置从文档原文里切出来就是这一句
    [src] = graded["feedback"]["sources"]
    content = (
        await client.get(f"/documents/{src['doc_id']}/content", headers=as_user(DEMO))
    ).json()["data"]
    assert content["text"][src["char_start"] : src["char_end"]] == point

    overview = (await client.get(f"/knowledge-bases/{kb_id}/learn", headers=as_user(DEMO))).json()[
        "data"
    ]
    assert overview["unfinished"]["round_id"] == first["id"]
    assert (overview["unfinished"]["section_id"], overview["unfinished"]["answered"]) == (
        section,
        1,
    )
    assert overview["documents"][0]["sections"][0]["state"] == "learning"  # 这一轮还没做完

    r = await client.get(
        f"/knowledge-bases/{kb_id}/learn/sections/{section}", headers=as_user(DEMO)
    )
    detail = r.json()["data"]
    assert detail["title"] == "Topic 0"
    assert [(p["right"], p["kind"]) for p in detail["past"]] == [(True, "choice")]
    assert detail["past"][0]["sources"][0]["char_start"] == src["char_start"]  # 答过的题也能点出处

    missing = await client.get(
        f"/knowledge-bases/{kb_id}/learn/sections/{section}9", headers=as_user(DEMO)
    )
    assert missing.status_code == 404


async def test_the_demo_tutor_follows_up_short_explanations(client, db, real_wiring) -> None:
    kb_id = await demo_kb(client, db)
    r = await client.post(
        f"/knowledge-bases/{kb_id}/learn/rounds",
        json={"preference": "explain"},
        headers=as_user(DEMO),
    )
    round_id = r.json()["data"]["id"]
    view = (await answer(client, round_id, 0, "short", user=DEMO)).json()["data"]
    assert view["follow_up"]["question"] == "What is the main point of this section?"
    view = (
        await answer(
            client, round_id, 0, "it explains the topic clearly", user=DEMO, follow_up=True
        )
    ).json()["data"]
    assert view["feedback"]["right"] is True


async def test_learn_settings_are_one_per_person(client, learn) -> None:
    """学习设置每个人一份, 所有知识库通用: 题型 + 每轮几道题."""
    a = await make_kb(client, name="a")
    b = await make_kb(client, name="b")
    h = as_user(ALICE)
    got = (await client.get("/me/learn-settings", headers=h)).json()["data"]
    assert got == {"preference": "auto", "round_length": 10, "follow_up": True}  # 没设过

    r = await client.put("/me/learn-settings", json={"round_length": 5}, headers=h)
    assert r.json()["data"] == {"preference": "auto", "round_length": 5, "follow_up": True}
    # 旧接口 (手机 App 还在用) 改的也是这一份, 不动每轮题数; kb_id 只用来查权限
    r = await client.put(f"/knowledge-bases/{a}/learn/preference", json={"preference": "cards"}, headers=h)
    assert r.status_code == 200
    got = (await client.get("/me/learn-settings", headers=h)).json()["data"]
    assert got == {"preference": "cards", "round_length": 5, "follow_up": True}
    # 关掉追问: 只改这一项, 其余不动
    r = await client.put("/me/learn-settings", json={"follow_up": False}, headers=h)
    assert r.json()["data"] == {"preference": "cards", "round_length": 5, "follow_up": False}
    for kb_id in (a, b):  # 两个知识库一样
        overview = (await client.get(f"/knowledge-bases/{kb_id}/learn", headers=h)).json()["data"]
        assert overview["preference"] == "cards"
    # 别人的学习设置不受影响
    got = (await client.get("/me/learn-settings", headers=as_user(BOB))).json()["data"]
    assert got == {"preference": "auto", "round_length": 10, "follow_up": True}
    # 别人的私有知识库: 不能借旧接口设
    r = await client.put(
        f"/knowledge-bases/{a}/learn/preference", json={"preference": "quick"}, headers=as_user(BOB)
    )
    assert r.status_code == 404
    # 不在 5 / 10 / 15 / 20 里的题数不收
    r = await client.put("/me/learn-settings", json={"round_length": 7}, headers=h)
    assert r.status_code == 422


async def test_a_round_uses_the_learn_settings(client, learn) -> None:
    kb_id = await make_kb(client)
    h = as_user(ALICE)
    await client.put("/me/learn-settings", json={"round_length": 5, "preference": "cards"}, headers=h)
    # 请求里不带题型: 用设置里的; 题数也取自设置
    data = (await client.post(f"/knowledge-bases/{kb_id}/learn/rounds", json={}, headers=h)).json()["data"]
    assert data["total"] == 5
    assert data["question"]["kind"] == "card"
    # 首页的 Continue 知道这一轮一共几道
    overview = (await client.get(f"/knowledge-bases/{kb_id}/learn", headers=h)).json()["data"]
    assert overview["unfinished"]["total"] == 5


async def test_old_per_library_question_type_is_still_read(client, db, learn) -> None:
    """改成全局之前按知识库存的题型: 还没存过全局设置时, 用最近改过的那一份."""
    from datetime import UTC, datetime, timedelta

    now = datetime.now(UTC)
    await db["learn_preferences"].insert_many(
        [
            {"_id": f"{ALICE}:kb1", "owner_id": ALICE, "kb_id": "kb1", "preference": "quick", "updated_at": now - timedelta(days=1)},
            {"_id": f"{ALICE}:kb2", "owner_id": ALICE, "kb_id": "kb2", "preference": "explain", "updated_at": now},
        ]
    )
    h = as_user(ALICE)
    got = (await client.get("/me/learn-settings", headers=h)).json()["data"]
    assert got == {"preference": "explain", "round_length": 10, "follow_up": True}
    # 第一次存全局时, 没改的题型沿用旧的
    r = await client.put("/me/learn-settings", json={"round_length": 15}, headers=h)
    assert r.json()["data"] == {"preference": "explain", "round_length": 15, "follow_up": True}


async def test_a_dictated_answer_is_fixed_against_the_source(client, db, learn, use_llm) -> None:
    """语音作答说完后: 模型对照题目和原文改掉听错的字 (平台模型, 不扣学习额度)."""
    kb_id = await make_kb(client)
    round_id = (await start(client, kb_id, preference="explain")).json()["data"]["id"]
    fake = use_llm(FakeLLM(['{"text": "webpack 是打包工具"}']))
    r = await client.post(
        f"/learn/rounds/{round_id}/dictation",
        json={"text": "玩排骨是打包工具"},
        headers=as_user(ALICE),
    )
    assert r.json()["data"]["text"] == "webpack 是打包工具"
    system, messages = fake.calls[0]
    assert "<transcript>\n玩排骨是打包工具" in messages[-1].content
    assert "<source>" in messages[-1].content  # 原文给了模型, 用来认术语
    # 不扣学习额度, 但用量照样记账 (平台的钱)
    row = await db["llm_usage"].find_one({"step": "dictation"})
    assert row is not None and (row["user_id"], row["source"]) == (ALICE, "platform")


async def test_dictation_falls_back_to_the_raw_text(client, learn, use_llm) -> None:
    kb_id = await make_kb(client)
    round_id = (await start(client, kb_id, preference="explain")).json()["data"]["id"]
    use_llm(FakeLLM(["not json"]))
    url = f"/learn/rounds/{round_id}/dictation"
    r = await client.post(url, json={"text": "原样"}, headers=as_user(ALICE))
    assert (r.status_code, r.json()["data"]["text"]) == (200, "原样")
    # 别人的这一轮: 404
    r = await client.post(url, json={"text": "x"}, headers=as_user(BOB))
    assert r.status_code == 404
