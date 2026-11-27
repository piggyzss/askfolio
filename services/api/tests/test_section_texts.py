"""按节取原文 (documents.api.section_texts / read_section_texts): 截短、去空白、位置换算."""

from datetime import UTC, datetime

from app.modules.documents import api as documents
from bson import ObjectId


async def add_doc(db, kb_id: str, status: str = "ready") -> str:
    oid = ObjectId()
    now = datetime.now(UTC)
    await db.documents.insert_one(
        {
            "_id": oid,
            "kb_id": kb_id,
            "owner_id": "u1",
            "filename": f"{oid}.md",
            "content_type": "text/markdown",
            "size_bytes": 1,
            "status": status,
            "sha256": str(oid),  # 同一知识库里内容不重复的唯一索引
            "created_at": now,
            "updated_at": now,
            "deleted": False,
        }
    )
    return str(oid)


async def add_sections(db, kb_id: str, doc_id: str, bodies: list[str]) -> None:
    """规范文本就是各节原文首尾相接."""
    await db.document_texts.insert_one(
        {"_id": doc_id, "text": "".join(bodies), "text_format": "markdown"}
    )
    pos = 0
    for seq, body in enumerate(bodies):
        await db.document_sections.insert_one(
            {
                "doc_id": doc_id,
                "kb_id": kb_id,
                "seq": seq,
                "title": f"T{seq}",
                "char_start": pos,
                "char_end": pos + len(body),
                "method": "headings",
            }
        )
        pos += len(body)


async def test_text_is_stripped_and_text_start_points_at_its_first_char(db) -> None:
    doc = await add_doc(db, "kb1")
    bodies = ["first\n", "\n\n  second part \n"]
    await add_sections(db, "kb1", doc, bodies)
    full = "".join(bodies)

    first, second = await documents.section_texts(db, "kb1")
    assert (second.section_id, second.title) == (f"{doc}:1", "T1")
    assert second.text == "second part"
    assert (second.char_start, second.char_end) == (6, len(full))  # 读的那一段: 没截短
    # 去掉开头空白后, 文字的第 0 个字在全文里的位置 (出处换算靠它)
    assert full[second.text_start : second.text_start + len(second.text)] == second.text
    assert first.text_start == first.char_start == 0


async def test_max_chars_cuts_before_stripping(db) -> None:
    doc = await add_doc(db, "kb1")
    await add_sections(db, "kb1", doc, ["  abcdefgh"])
    (s,) = await documents.section_texts(db, "kb1", max_chars=5)
    assert (s.char_start, s.char_end) == (0, 5)  # 先按字数截 [0, 5) = "  abc"
    assert (s.text, s.text_start) == ("abc", 2)  # 再去空白


async def test_only_ready_documents_and_the_wanted_ones(db) -> None:
    a = await add_doc(db, "kb1")
    b = await add_doc(db, "kb1")
    pending = await add_doc(db, "kb1", status="processing")
    other = await add_doc(db, "kb2")
    for doc in (a, b, pending):
        await add_sections(db, "kb1", doc, ["text"])
    await add_sections(db, "kb2", other, ["text"])

    assert {s.doc_id for s in await documents.section_texts(db, "kb1")} == {a, b}
    assert [s.doc_id for s in await documents.section_texts(db, "kb1", doc_ids={b})] == [b]


async def test_list_sections_returns_typed_rows(db) -> None:
    doc = await add_doc(db, "kb1")
    await add_sections(db, "kb1", doc, ["one", "two"])
    rows = await documents.list_sections(db, "kb1", doc_id=doc, seq=1)
    assert [(r.section_id, r.seq, r.char_start, r.char_end) for r in rows] == [
        (f"{doc}:1", 1, 3, 6)
    ]
