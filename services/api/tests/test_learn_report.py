"""学习报告: 统计 (纯函数 build) + 两个接口 (生成 / 最近一份).

统计用手搭的总览和作答记录测, 不跑真的一轮: 一轮怎么改变章节状态由 test_learn_progress 管.
点评要调模型, 这里没配平台模型: 报告照样生成, 点评为空.
"""

from datetime import UTC, datetime, timedelta

from app.modules.learn.schemas import LearnDocumentView, LearnOverview, LearnSectionView
from app.modules.learn.services.report import build
from tests.conftest import ALICE, BOB, FakeLLM, as_user, make_kb

T0 = datetime(2026, 11, 1, 9, 0, tzinfo=UTC)


def overview(*states: str) -> LearnOverview:
    sections = [
        LearnSectionView(id=f"d1:{i}", title=f"S{i}", state=s) for i, s in enumerate(states)
    ]  # type: ignore[arg-type]
    return LearnOverview(
        documents=[
            LearnDocumentView(
                id="d1", title="Notes", content_type="text/markdown", sections=sections
            )
        ],
        unfinished=None,
    )


def answer(section: str, right: bool, day: int, prompt: str = "Q?") -> dict:
    source = {"name": "Notes", "before": "", "highlight": "x", "after": ""}
    return {
        "section_id": section,
        "right": right,
        "answered_at": T0 + timedelta(days=day),
        "prompt": prompt,
        "sources": [source],
    }


def test_counts_known_and_activity() -> None:
    view = overview("star", "familiar", "review", "learning", "new", "new")
    answers = [answer("d1:0", True, 0), answer("d1:2", False, 0), answer("d1:2", True, 3)]
    r = build(view, answers, ["why?"], 4, None)
    assert (r["sections_total"], r["practiced"], r["known"]) == (6, 4, 2)
    assert r["counts"] == {"new": 2, "learning": 1, "review": 1, "familiar": 1, "star": 1}
    assert (r["answers"], r["right"], r["active_days"]) == (3, 2, 2)
    assert (r["first_at"], r["last_at"]) == (T0, T0 + timedelta(days=3))
    assert (r["asked"], r["recent_questions"], r["previous"]) == (4, ["why?"], None)


def test_weak_sections_carry_the_latest_missed_question() -> None:
    view = overview("review", "star")
    answers = [answer("d1:0", False, 0, "old miss"), answer("d1:0", False, 1, "new miss")]
    r = build(view, answers, [], 0, None)
    assert [w["title"] for w in r["weak"]] == ["S0"]
    assert r["weak"][0]["missed"] == "new miss"
    assert r["weak"][0]["source"]["highlight"] == "x"
    assert [s["title"] for s in r["strong"]] == ["S1"]


def test_next_steps_review_first_then_unfinished_then_new() -> None:
    view = overview("new", "learning", "review", "familiar", "new")
    r = build(view, [], [], 0, None)
    assert [n["title"] for n in r["next"]] == ["S2", "S1", "S0"]


def test_compares_with_the_previous_report() -> None:
    previous = {"created_at": T0, "report": {"practiced": 1, "known": 0}}
    r = build(overview("star", "new"), [], [], 0, previous)
    assert r["previous"] == {"created_at": T0, "practiced": 1, "known": 0}


async def test_no_report_yet_then_generate_and_read_back(client) -> None:
    kb_id = await make_kb(client)
    r = await client.get(f"/knowledge-bases/{kb_id}/learn/reports/latest", headers=as_user(ALICE))
    assert (r.status_code, r.json()["data"]) == (200, None)

    r = await client.post(
        f"/knowledge-bases/{kb_id}/learn/reports", json={"locale": "zh"}, headers=as_user(ALICE)
    )
    assert r.status_code == 201
    first = r.json()["data"]
    assert (first["sections_total"], first["answers"], first["commentary"], first["previous"]) == (
        0,
        0,
        None,
        None,
    )

    # 第二份和第一份比
    second = (
        await client.post(
            f"/knowledge-bases/{kb_id}/learn/reports", json={}, headers=as_user(ALICE)
        )
    ).json()["data"]
    assert second["previous"]["practiced"] == 0
    latest = (
        await client.get(f"/knowledge-bases/{kb_id}/learn/reports/latest", headers=as_user(ALICE))
    ).json()["data"]
    assert latest["id"] == second["id"]


async def test_no_report_on_someone_elses_private_kb(client) -> None:
    kb_id = await make_kb(client)
    r = await client.post(f"/knowledge-bases/{kb_id}/learn/reports", json={}, headers=as_user(BOB))
    assert r.status_code == 404
    r = await client.get(f"/knowledge-bases/{kb_id}/learn/reports/latest", headers=as_user(BOB))
    assert r.status_code == 404


async def test_deleting_the_knowledge_base_deletes_its_reports(client, db) -> None:
    kb_id = await make_kb(client)
    await client.post(f"/knowledge-bases/{kb_id}/learn/reports", json={}, headers=as_user(ALICE))
    assert await db.learn_reports.count_documents({"kb_id": kb_id}) == 1
    await client.delete(f"/knowledge-bases/{kb_id}", headers=as_user(ALICE))
    assert await db.learn_reports.count_documents({"kb_id": kb_id}) == 0


async def test_the_model_writes_a_short_comment_from_the_numbers(client, db, use_llm) -> None:
    kb_id = await make_kb(client)
    await db.learn_answers.insert_one(
        {"owner_id": ALICE, "kb_id": kb_id, **answer("d1:0", True, 0), "round_id": "r1"}
    )
    fake = use_llm(FakeLLM(['{"comment": "Good start. Try S0 next."}']))
    r = await client.post(
        f"/knowledge-bases/{kb_id}/learn/reports", json={"locale": "zh"}, headers=as_user(ALICE)
    )
    report = r.json()["data"]
    assert (report["answers"], report["commentary"]) == (1, "Good start. Try S0 next.")
    system, messages = fake.calls[0]
    assert "Simplified Chinese" in system
    assert '"answers": 1' in messages[-1].content  # 模型拿到的是程序算好的数字
    # 点评走平台模型, 用量照样记账
    assert await db.llm_usage.count_documents({"step": "report", "kb_id": kb_id}) == 1


async def test_a_broken_comment_does_not_break_the_report(client, db, use_llm) -> None:
    kb_id = await make_kb(client)
    await db.learn_answers.insert_one(
        {"owner_id": ALICE, "kb_id": kb_id, **answer("d1:0", True, 0), "round_id": "r1"}
    )
    use_llm(FakeLLM(["not json"]))
    r = await client.post(
        f"/knowledge-bases/{kb_id}/learn/reports", json={}, headers=as_user(ALICE)
    )
    assert (r.status_code, r.json()["data"]["commentary"]) == (201, None)
