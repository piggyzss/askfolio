"""「关于你」: 存取接口, 校验, 以及它怎么进到问答、出题的提示词里 (身份 + 知识库的用途)."""

from app.modules.learner_profile.schemas import LearnerProfile
from app.modules.learner_profile.service import describe
from tests.ask_helpers import ask, make_ready_kb
from tests.conftest import ALICE, BOB, FakeLLM, as_user, make_kb
from tests.test_learn_api import learn, start  # noqa: F401  (learn 是 fixture)

URL = "/me/learner-profile"


async def test_not_answered_until_saved_or_skipped(client) -> None:
    r = await client.get(URL, headers=as_user(ALICE))
    assert r.json()["data"] | {"updated_at": None} == {
        "role": None,
        "detail": None,
        "uses": [],
        "answered": False,
        "updated_at": None,
    }
    # 跳过 = 全空也存一份: 以后不再弹「先认识一下你」
    r = await client.put(URL, json={}, headers=as_user(ALICE))
    assert (r.json()["data"]["answered"], r.json()["data"]["role"]) == (True, None)


async def test_save_and_read_back_per_user(client) -> None:
    body = {"role": "student", "detail": "university", "uses": ["exam", "learn", "exam"]}
    r = await client.put(URL, json=body, headers=as_user(ALICE))
    data = r.json()["data"]
    # 重复的用途去掉, 顺序不变 (第一项是新建知识库的默认用途)
    assert (data["role"], data["detail"], data["uses"]) == (
        "student",
        "university",
        ["exam", "learn"],
    )
    assert (await client.get(URL, headers=as_user(BOB))).json()["data"]["answered"] is False


async def test_detail_must_belong_to_the_role(client) -> None:
    for body in ({"role": "student", "detail": "developer"}, {"detail": "university"}):
        r = await client.put(URL, json=body, headers=as_user(ALICE))
        assert r.status_code == 422
    r = await client.put(URL, json={"role": "worker", "uses": ["fly"]}, headers=as_user(ALICE))
    assert r.status_code == 422


def test_describe_prefers_the_knowledge_base_purpose() -> None:
    p = LearnerProfile(role="student", detail="university", uses=["learn"], answered=True)
    assert describe(p, "exam") == (
        "The learner is a student, at university. They use this knowledge base for preparing for an exam."
    )
    # 知识库没选用途: 跟着「关于你」
    assert describe(p, None).endswith("They mainly use the app for learning something new.")
    # 「其他」不写进去; 什么都没选 → 空 (提示词里就没有这一段)
    other = LearnerProfile(role="worker", detail="other", answered=True)
    assert describe(other, None) == "The learner is a working professional."
    assert describe(LearnerProfile(answered=True), None) == ""


async def test_knowledge_base_keeps_its_purpose(client) -> None:
    r = await client.post(
        "/knowledge-bases", json={"name": "考研", "purpose": "exam"}, headers=as_user(ALICE)
    )
    kb = r.json()["data"]
    assert kb["purpose"] == "exam"
    r = await client.patch(
        f"/knowledge-bases/{kb['id']}", json={"purpose": "interview"}, headers=as_user(ALICE)
    )
    assert r.json()["data"]["purpose"] == "interview"
    r = await client.post(
        "/knowledge-bases", json={"name": "x", "purpose": "fly"}, headers=as_user(ALICE)
    )
    assert r.status_code == 422


async def test_ask_puts_it_in_the_system_prompt(client, db, use_llm) -> None:
    fake = use_llm(FakeLLM(["ok"]))
    kb_id = await make_ready_kb(client, db)
    await ask(client, kb_id)
    assert "About the learner" not in fake.calls[-1][0]  # 没选过: 没有这一段

    await client.put(URL, json={"role": "worker", "detail": "developer"}, headers=as_user(ALICE))
    await client.patch(
        f"/knowledge-bases/{kb_id}", json={"purpose": "interview"}, headers=as_user(ALICE)
    )
    await ask(client, kb_id)
    system, messages = fake.calls[-1]
    assert "working as a software developer" in system
    assert "preparing for job interviews" in system
    assert "About the learner" not in messages[-1].content  # 在系统提示词里, 不在用户消息里


async def test_round_passes_it_to_the_question_writer(client, learn) -> None:  # noqa: F811
    kb_id = await make_kb(client)
    await client.put(
        URL,
        json={"role": "student", "detail": "high_school", "uses": ["exam"]},
        headers=as_user(ALICE),
    )
    await start(client, kb_id)
    block = learn["writer"].learners[-1]
    assert "in high school" in block and "preparing for an exam" in block
    # 别人公开的知识库: 不用主人选的用途, 跟着自己的「关于你」
    await client.patch(
        f"/knowledge-bases/{kb_id}",
        json={"visibility": "public", "purpose": "work"},
        headers=as_user(ALICE),
    )
    await client.put(URL, json={"role": "explorer", "uses": ["learn"]}, headers=as_user(BOB))
    await start(client, kb_id, user=BOB)
    block = learn["writer"].learners[-1]
    assert "self-directed learner" in block and "learning something new" in block
    assert "looking things up for work" not in block
