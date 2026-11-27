"""按样卷出题 (docs/ideas/learn/exam-from-sample.md): 读格式 → 出卷 → 交卷判分.

假模型按系统提示词认出是哪一步, 回一段固定的 JSON.
"""

import json

from app.core.errors import ErrorCode
from app.modules.learn.exams import grading
from app.modules.learn.exams.writer import parse_blueprint
from tests.conftest import ALICE, BOB, FakeLLM, as_user, make_kb, run_worker, upload

SAMPLE = b"""# Biology midterm (60 minutes)

Part I Multiple choice (2 x 3 points)
1. Which organelle ... A. ... B. ... C. ... D. ...

Part II Short answer (1 x 10 points)
Explain how ...
"""
NOTES = b"""# Cells

The mitochondrion is the organelle that produces most of the cell's energy as ATP.
Ribosomes build proteins by reading messenger RNA, one codon at a time, in the cytoplasm.

# Photosynthesis

Chloroplasts capture light energy and turn carbon dioxide and water into glucose and oxygen.
"""

BLUEPRINT = {
    "title": "Biology midterm",
    "minutes": 60,
    "parts": [
        {
            "title": "Multiple choice",
            "kind": "choice",
            "count": 2,
            "points": 3,
            "instructions": "Pick one.",
        },
        {
            "title": "Short answer",
            "kind": "short_answer",
            "count": 1,
            "points": 10,
            "instructions": "",
        },
    ],
    "unsupported": ["Diagram labelling"],
}
CHOICE = {
    "questions": [
        {
            "prompt": "What makes ATP?",
            "options": ["Ribosome", "Mitochondrion", "Nucleus", "Wall"],
            "answer": "B",
            "explanation": "Mitochondria make ATP.",
            "passage": 1,
        },
        {
            "prompt": "What builds proteins?",
            "options": ["Ribosome", "Chloroplast", "Golgi", "Vacuole"],
            "answer": "A",
            "explanation": "Ribosomes read mRNA.",
            "passage": 1,
        },
    ]
}
SHORT = {
    "questions": [
        {
            "prompt": "Explain photosynthesis.",
            "answer": "light energy; CO2 + water -> glucose + oxygen",
            "explanation": "",
            "passage": 1,
        }
    ]
}


class ExamLLM(FakeLLM):
    """按系统提示词回不同的 JSON: 读格式 / 出选择题 / 出简答题 / 批改."""

    def __init__(self, grade_score: float = 6) -> None:
        super().__init__([])
        self.grade_score = grade_score

    async def stream(self, *, system, messages, options=None, **kw):
        text = messages[-1].content
        if "read a sample exam paper" in system:
            body = BLUEPRINT
        elif "grade short answers" in system:
            qid = text.split('id="')[1].split('"')[0]
            body = {
                "grades": [{"id": qid, "score": self.grade_score, "feedback": "Missed oxygen."}]
            }
        elif "Kind: choice" in text:
            body = CHOICE
        else:
            body = SHORT
        self.chunks = [json.dumps(body)]
        async for event in super().stream(system=system, messages=messages):
            yield event


async def ready_kb(client, db) -> tuple[str, str]:
    kb = await make_kb(client)
    sample = (await upload(client, kb, "midterm.md", SAMPLE)).json()["data"]["id"]
    assert await run_worker(db)
    await upload(client, kb, "notes.md", NOTES)
    assert await run_worker(db)
    return kb, sample


async def test_sample_to_blueprint_to_exam_to_score(client, db, use_llm) -> None:
    fake = use_llm(ExamLLM())
    kb, sample = await ready_kb(client, db)

    r = await client.post(
        f"/knowledge-bases/{kb}/exams/blueprint",
        json={"sample_doc_id": sample},
        headers=as_user(ALICE),
    )
    assert r.status_code == 200, r.text
    blueprint = r.json()["data"]
    assert [p["kind"] for p in blueprint["parts"]] == ["choice", "short_answer"]
    assert blueprint["unsupported"] == ["Diagram labelling"]
    assert "Which organelle" in fake.calls[0][1][-1].content  # 样卷原文发给了模型

    r = await client.post(
        f"/knowledge-bases/{kb}/exams",
        json={"blueprint": blueprint, "exclude_doc_id": sample},
        headers=as_user(ALICE),
    )
    assert r.status_code == 201, r.text
    exam = r.json()["data"]
    assert exam["title"] == "Biology midterm" and exam["result"] is None
    choice, short = exam["parts"]
    assert [q["id"] for q in choice["questions"]] == ["q1_1", "q1_2"]
    assert "answer" not in json.dumps(choice["questions"])  # 作答时看不到答案
    # 出题用的是笔记, 不是样卷
    part_messages = [m[-1].content for _, m in fake.calls[1:3]]
    assert all("mitochondrion" in t.lower() or "chloroplast" in t.lower() for t in part_messages)
    assert not any("Which organelle" in t for t in part_messages)

    answers = {"q1_1": "b", "q1_2": "C", "q2_1": "Plants use light to make glucose."}
    r = await client.post(
        f"/exams/{exam['id']}/submit", json={"answers": answers}, headers=as_user(ALICE)
    )
    assert r.status_code == 200, r.text
    result = r.json()["data"]["result"]
    assert result["max_score"] == 16
    assert [p["score"] for p in result["parts"]] == [3, 6]
    assert result["score"] == 9
    by_id = {q["id"]: q for q in result["questions"]}
    assert by_id["q1_1"]["correct"] and not by_id["q1_2"]["correct"]
    assert by_id["q1_2"]["expected"] == "A"
    assert by_id["q2_1"]["feedback"] == "Missed oxygen."
    assert by_id["q1_1"]["source"]["name"] == "notes.md"

    # 只判一次分
    again = await client.post(
        f"/exams/{exam['id']}/submit", json={"answers": {}}, headers=as_user(ALICE)
    )
    assert again.status_code == 409 and again.json()["code"] == ErrorCode.EXAM_SUBMITTED

    listed = (await client.get(f"/knowledge-bases/{kb}/exams", headers=as_user(ALICE))).json()[
        "data"
    ]
    assert [(e["id"], e["score"], e["max_score"]) for e in listed] == [(exam["id"], 9, 16)]
    # 用量: 读格式 1 + 两部分 2 + 批改 1, 都记 step=exam
    steps = [row["step"] async for row in db["llm_usage"].find({})]
    assert steps == ["exam"] * 4


async def test_unanswered_short_answers_cost_nothing(client, db, use_llm) -> None:
    fake = use_llm(ExamLLM())
    kb, sample = await ready_kb(client, db)
    bp = {**BLUEPRINT, "parts": BLUEPRINT["parts"][1:]}
    exam = (
        await client.post(
            f"/knowledge-bases/{kb}/exams", json={"blueprint": bp}, headers=as_user(ALICE)
        )
    ).json()["data"]
    calls = len(fake.calls)
    r = await client.post(
        f"/exams/{exam['id']}/submit", json={"answers": {}}, headers=as_user(ALICE)
    )
    assert r.json()["data"]["result"]["score"] == 0
    assert len(fake.calls) == calls  # 没作答的简答题不调模型


async def test_exams_are_private(client, db, use_llm) -> None:
    use_llm(ExamLLM())
    kb, _ = await ready_kb(client, db)
    exam = (
        await client.post(
            f"/knowledge-bases/{kb}/exams", json={"blueprint": BLUEPRINT}, headers=as_user(ALICE)
        )
    ).json()["data"]
    assert (await client.get(f"/exams/{exam['id']}", headers=as_user(BOB))).status_code == 404
    r = await client.post(f"/exams/{exam['id']}/submit", json={"answers": {}}, headers=as_user(BOB))
    assert r.status_code == 404
    # 删知识库, 卷子一起删
    await client.delete(f"/knowledge-bases/{kb}", headers=as_user(ALICE))
    assert await db["exams"].count_documents({}) == 0


async def test_bad_model_output_is_a_retryable_error(client, db, use_llm) -> None:
    class Broken(ExamLLM):
        async def stream(self, *, system, messages, options=None, **kw):
            self.chunks = ['{"questions": [{"prompt": "x", "options": ["a"], "answer": "Z"}]}']
            async for e in FakeLLM.stream(self, system=system, messages=messages):
                yield e

    use_llm(Broken())
    kb, _ = await ready_kb(client, db)
    r = await client.post(
        f"/knowledge-bases/{kb}/exams", json={"blueprint": BLUEPRINT}, headers=as_user(ALICE)
    )
    assert r.status_code == 502 and r.json()["code"] == ErrorCode.LEARN_GENERATION_FAILED


async def test_sample_must_be_a_ready_document(client, db, use_llm) -> None:
    use_llm(ExamLLM())
    kb = await make_kb(client)
    r = await client.post(
        f"/knowledge-bases/{kb}/exams/blueprint",
        json={"sample_doc_id": "nope"},
        headers=as_user(ALICE),
    )
    assert r.status_code == 409 and r.json()["code"] == ErrorCode.NOTHING_TO_LEARN


# ----------------------------------------------------------------------------- 纯函数


def test_objective_grading() -> None:
    assert grading.is_correct("choice", "B", [], "(b)")
    assert not grading.is_correct("choice", "B", [], "")
    assert grading.is_correct("true_false", "false", [], "错")
    assert grading.is_correct("fill_blank", "Mitochondrion", ["mitochondria"], "  mitochondria. ")
    assert grading.is_correct("fill_blank", "线粒体", [], "线粒体。")
    assert not grading.is_correct("fill_blank", "ribosome", [], "ribosomes")


def test_blueprint_is_clamped() -> None:
    bp = parse_blueprint(
        {
            "title": "T",
            "minutes": 999,
            "parts": [
                {"title": "A", "kind": "choice", "count": 40, "points": 2},
                {"title": "Listening", "kind": "listening", "count": 5, "points": 2},
            ],
        }
    )
    assert bp.minutes == 240
    assert [(p.title, p.count) for p in bp.parts] == [("A", 20)]


# ----------------------------------------------------------------------------- 演示模式

DEMO = "github:e2e-user"  # 开发环境里用演示版的用户 (config.learn_demo_users)


async def test_demo_user_gets_the_scripted_writer_and_spends_nothing(client, db) -> None:
    """演示用户: 路由组装依赖时换成演示版出卷器. 不调模型, 不扣次数, 不记用量 (没配平台模型也能用)."""
    kb = await make_kb(client, user=DEMO)
    sample = (await upload(client, kb, "midterm.md", SAMPLE, user=DEMO)).json()["data"]["id"]
    assert await run_worker(db)
    await upload(client, kb, "notes.md", NOTES, user=DEMO)
    assert await run_worker(db)
    me = as_user(DEMO)

    r = await client.post(
        f"/knowledge-bases/{kb}/exams/blueprint", json={"sample_doc_id": sample}, headers=me
    )
    assert r.status_code == 200, r.text
    blueprint = r.json()["data"]
    assert blueprint["title"] == "Demo exam"

    r = await client.post(
        f"/knowledge-bases/{kb}/exams",
        json={"blueprint": blueprint, "exclude_doc_id": sample},
        headers=me,
    )
    assert r.status_code == 201, r.text
    exam = r.json()["data"]
    r = await client.post(
        f"/exams/{exam['id']}/submit", json={"answers": {"q2_1": "something"}}, headers=me
    )
    assert r.status_code == 200, r.text
    assert r.json()["data"]["result"]["parts"][1]["score"] == 5  # 演示版简答一律给一半分
    assert await db["llm_usage"].count_documents({"step": "exam"}) == 0
    assert await db["quota"].count_documents({}) == 0
