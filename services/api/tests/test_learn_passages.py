"""取要考的原文 (DocumentPassages): 按章节取; 还没切节的文档退回 "一个父块当一节"."""

import pytest
from app.errors import NothingToLearnError
from app.learn.passages import MAX_PASSAGES, DocumentPassages, section_title, spread
from bson import ObjectId


async def add_doc(db, kb_id: str, name: str, *, deleted: bool = False) -> str:
    oid = ObjectId()
    # sha256 每份不同: documents 上有 "同一知识库里内容不重复" 的唯一索引
    await db.documents.insert_one(
        {"_id": oid, "kb_id": kb_id, "filename": name, "sha256": str(oid), "deleted": deleted}
    )
    return str(oid)


async def add_sections(db, kb_id: str, doc_id: str, parts: list[tuple[str, str]]) -> None:
    """parts: (标题, 这一节的原文). 规范文本就是各节原文首尾相接"""
    text = "".join(body for _, body in parts)
    await db.document_texts.insert_one({"_id": doc_id, "text": text, "text_format": "markdown"})
    pos = 0
    for seq, (title, body) in enumerate(parts):
        await db.document_sections.insert_one(
            {
                "doc_id": doc_id,
                "kb_id": kb_id,
                "seq": seq,
                "title": title,
                "char_start": pos,
                "char_end": pos + len(body),
                "method": "headings",
            }
        )
        pos += len(body)


async def add_parents(db, kb_id: str, doc_id: str, texts: list[str]) -> None:
    await db.parent_chunks.insert_many(
        [{"doc_id": doc_id, "kb_id": kb_id, "seq": i, "text": t} for i, t in enumerate(texts)]
    )


async def test_sections_are_the_passages(db) -> None:
    a = await add_doc(db, "kb1", "react.md")
    await add_sections(
        db, "kb1", a, [("State", "## State\nstate text\n"), ("Hooks", "## Hooks\nhooks\n")]
    )
    passages = await DocumentPassages(db).passages_for({"level": "mixed", "kb_id": "kb1"})
    assert [(p["section_id"], p["section_title"]) for p in passages] == [
        (f"{a}:0", "State"),
        (f"{a}:1", "Hooks"),
    ]
    assert passages[1]["text"] == "## Hooks\nhooks"  # 规范文本里这一节的那一段
    assert passages[0]["document_title"] == "react.md"


async def test_documents_without_sections_fall_back_to_parent_chunks(db) -> None:
    a = await add_doc(db, "kb1", "new.md")
    await add_sections(db, "kb1", a, [("Only", "only section\n")])
    await add_parents(db, "kb1", a, ["ignored: this doc has sections"])
    old = await add_doc(db, "kb1", "old.md")
    await add_parents(db, "kb1", old, ["# Intro\nHello", "Body text"])

    passages = await DocumentPassages(db).passages_for({"level": "mixed", "kb_id": "kb1"})
    by_doc = {p["section_id"]: p["section_title"] for p in passages}
    assert by_doc == {f"{a}:0": "Only", f"{old}:p0": "Intro", f"{old}:p1": "Part 2"}


async def test_one_section_or_one_parent(db) -> None:
    a = await add_doc(db, "kb1", "a.md")
    await add_sections(db, "kb1", a, [("One", "one\n"), ("Two", "two\n")])
    old = await add_doc(db, "kb1", "old.md")
    await add_parents(db, "kb1", old, ["first", "second"])
    source = DocumentPassages(db)

    one = await source.passages_for({"level": "section", "kb_id": "kb1", "section_id": f"{a}:1"})
    assert [p["text"] for p in one] == ["two"]
    parent = await source.passages_for(
        {"level": "section", "kb_id": "kb1", "section_id": f"{old}:p1"}
    )
    assert [p["text"] for p in parent] == ["second"]
    doc = await source.passages_for({"level": "document", "kb_id": "kb1", "document_id": a})
    assert [p["section_title"] for p in doc] == ["One", "Two"]


async def test_deleted_documents_and_other_kbs_are_left_out(db) -> None:
    a = await add_doc(db, "kb1", "a.md")
    await add_sections(db, "kb1", a, [("Kept", "kept\n")])
    gone = await add_doc(db, "kb1", "gone.md", deleted=True)
    await add_sections(db, "kb1", gone, [("Gone", "gone\n")])
    other = await add_doc(db, "kb2", "other.md")
    await add_sections(db, "kb2", other, [("Other", "other\n")])

    passages = await DocumentPassages(db).passages_for({"level": "mixed", "kb_id": "kb1"})
    assert [p["section_title"] for p in passages] == ["Kept"]


async def test_nothing_indexed_means_nothing_to_learn(db) -> None:
    with pytest.raises(NothingToLearnError):
        await DocumentPassages(db).passages_for({"level": "mixed", "kb_id": "empty"})


def test_spread_picks_evenly_from_start_to_end() -> None:
    items = [{"i": i} for i in range(25)]
    picked = [x["i"] for x in spread(items, MAX_PASSAGES)]
    assert len(picked) == MAX_PASSAGES
    assert picked[0] == 0 and picked[-1] >= 20  # 不只取开头


def test_section_title() -> None:
    assert section_title("text\n## Custom hooks ##\nmore", 0) == "Custom hooks"
    assert section_title("no heading", 2) == "Part 3"
