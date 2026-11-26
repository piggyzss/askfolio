"""Ask 的建议问题: 模型从文档骨架出题, 只留检索验证得到这份文档的; 各文档轮流显示, 新的在前."""

from datetime import UTC, datetime, timedelta

from app.modules.documents.index.services import suggestions
from app.modules.documents.schemas import AnswerSource
from app.modules.documents.services import retrieval as retriever
from app.modules.documents.services.retrieval import Context
from app.rag.sections import SectionSpan
from tests.conftest import ALICE, BOB, as_user, make_kb, run_worker, upload
from tests.learn_fakes import tutor_for

TEXT = "## State\n\nState holds data. More.\n\n## Effects\n\nEffects run after render. More.\n"
SPANS = [SectionSpan(0, "State", 0, 36), SectionSpan(1, "Effects", 36, len(TEXT))]


async def no_usage(_) -> None:
    return None


def source(doc_id: str) -> AnswerSource:
    return AnswerSource(n=1, doc_id=doc_id, filename="a.md", char_start=0, char_end=1)


async def test_only_questions_that_retrieve_this_document_are_kept(db, monkeypatch) -> None:
    asked = {"questions": ["What is state?", "What is the weather?", "When do effects run?"]}
    _, llm, _ = tutor_for(asked)

    async def fake_retrieve(db, owner_id, kb_id, question):
        # 天气这道: 过不了门槛 (检索不到); 其余检索得到这份文档
        return (
            Context(sources=[], texts=[])
            if "weather" in question
            else Context([source("d1")], ["…"])
        )

    monkeypatch.setattr(retriever, "retrieve", fake_retrieve)
    kept = await suggestions.generate(
        db,
        doc_id="d1",
        kb_id="kb",
        owner_id=ALICE,
        text=TEXT,
        spans=SPANS,
        gateway=llm,
        on_usage=no_usage,
    )
    assert kept == ["What is state?", "When do effects run?"]
    _, messages = llm.calls[0]
    assert "- State: State holds data." in messages[0].content  # 只给骨架 (标题 + 第一句)


async def test_a_failure_means_no_suggestions_not_an_error(db) -> None:
    _, llm, _ = tutor_for("not json")
    kept = await suggestions.generate(
        db,
        doc_id="d1",
        kb_id="kb",
        owner_id=ALICE,
        text=TEXT,
        spans=SPANS,
        gateway=llm,
        on_usage=no_usage,
    )
    assert kept == []
    none = await suggestions.generate(
        db,
        doc_id="d1",
        kb_id="kb",
        owner_id=ALICE,
        text=TEXT,
        spans=SPANS,
        gateway=None,
        on_usage=no_usage,
    )
    assert none == []


async def test_documents_take_turns_newest_first(client, db) -> None:
    kb_id = await make_kb(client, visibility="public")
    now = datetime.now(UTC)
    await db.document_suggestions.insert_many(
        [
            {
                "_id": "old",
                "kb_id": kb_id,
                "questions": ["o1", "o2"],
                "created_at": now - timedelta(days=1),
            },
            {"_id": "new", "kb_id": kb_id, "questions": ["n1", "n2", "n3"], "created_at": now},
        ]
    )
    r = await client.get(f"/knowledge-bases/{kb_id}/suggestions", headers=as_user(BOB))
    assert [s["question"] for s in r.json()["data"]] == ["n1", "o1", "n2", "o2", "n3"]


async def test_private_suggestions_stay_private(client) -> None:
    kb_id = await make_kb(client)
    assert (
        await client.get(f"/knowledge-bases/{kb_id}/suggestions", headers=as_user(BOB))
    ).status_code == 404


async def test_indexing_stores_suggestions_and_delete_removes_them(client, db) -> None:
    # e2e 测试用户在开发环境里用固定的建议问题 (不调模型), 正好测索引这一步有没有接上
    demo = "github:e2e-user"
    kb_id = await make_kb(client, user=demo)
    text = "# Guide\n\n" + "".join(
        f"## Topic {i}\n\n" + "Words here. " * 60 + "\n\n" for i in range(3)
    )
    doc_id = (await upload(client, kb_id, "g.md", text.encode(), user=demo)).json()["data"]["id"]
    assert await run_worker(db)
    row = await db.document_suggestions.find_one({"_id": doc_id})
    assert row["questions"][0] == "What does “Topic 0” say?"

    assert (await client.delete(f"/documents/{doc_id}", headers=as_user(demo))).status_code == 204
    assert await db.document_suggestions.count_documents({"_id": doc_id}) == 0
