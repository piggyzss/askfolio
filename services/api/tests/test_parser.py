"""解析层 (Day 8 加 PDF / DOCX): 原始文件 → 规范文本; 以及它接到上传, 索引, 查看页上的效果.

样例文件在测试里现场生成, 不往仓库里放二进制文件:
  DOCX  用 python-docx 写一份
  PDF   手工拼一个最小的 PDF (一个字体, 每页一行字), 足够测 "抽出文字"
"""

import io

import pytest
from app.core.errors import UnreadableContentError
from app.rag.parser import by_extension, parse, parse_isolated
from app.rag.parser.pdf import join_pages
from bson import ObjectId
from docx import Document as WordDocument
from pypdf import PdfWriter
from tests.conftest import ALICE, BOB, as_user, make_kb, run_worker, upload

DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"


def make_pdf(*pages: str) -> bytes:
    """每页一行英文的最小 PDF. 对象的字节偏移 (xref) 要算准, 否则 PDF 阅读器会报损坏."""
    objects = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids ["
        + b" ".join(f"{4 + 2 * i} 0 R".encode() for i in range(len(pages)))
        + f"] /Count {len(pages)} >>".encode(),
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ]
    for i, text in enumerate(pages):
        content = f"BT /F1 12 Tf 72 720 Td ({text}) Tj ET".encode()
        objects.append(
            b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] "
            b"/Resources << /Font << /F1 3 0 R >> >> "
            + f"/Contents {5 + 2 * i} 0 R >>".encode()
        )
        objects.append(
            f"<< /Length {len(content)} >>\nstream\n".encode() + content + b"\nendstream"
        )
    out = io.BytesIO()
    out.write(b"%PDF-1.4\n")
    offsets = []
    for n, body in enumerate(objects, start=1):
        offsets.append(out.tell())
        out.write(f"{n} 0 obj\n".encode() + body + b"\nendobj\n")
    xref = out.tell()
    out.write(f"xref\n0 {len(objects) + 1}\n0000000000 65535 f \n".encode())
    for off in offsets:
        out.write(f"{off:010d} 00000 n \n".encode())
    out.write(
        f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode()
    )
    return out.getvalue()


def blank_pdf() -> bytes:
    """一页什么字都没有: 和扫描版 PDF 一样, 抽不出文字."""
    writer = PdfWriter()
    writer.add_blank_page(width=612, height=792)
    out = io.BytesIO()
    writer.write(out)
    return out.getvalue()


def make_docx() -> bytes:
    doc = WordDocument()
    doc.add_heading("Deploy guide", level=1)
    doc.add_paragraph("Push to railway to deploy.")
    doc.add_paragraph("")  # 空段落: 跳过
    doc.add_heading("Variables", level=2)
    doc.add_paragraph("Set the api key", style="List Bullet")
    table = doc.add_table(rows=2, cols=2)
    table.cell(0, 0).text, table.cell(0, 1).text = "Name", "Value"
    table.cell(1, 0).text, table.cell(1, 1).text = "MODE", "a|b"
    doc.add_paragraph("After the table.")
    out = io.BytesIO()
    doc.save(out)
    return out.getvalue()


# --------------------------解析函数--------------------------


def test_markdown_and_text_are_decoded_unchanged():
    # 和 Day 8 之前一模一样 (包括 \r\n): 旧文档的引用区间指的就是这份文本
    assert parse(b"# Hi\r\n\r\nthere", "text/markdown").text == "# Hi\r\n\r\nthere"
    assert parse(b"plain", "text/plain").text_format == "plain"


def test_non_utf8_text_is_unreadable():
    with pytest.raises(UnreadableContentError):
        parse(b"\xff\xfe\x00bad", "text/plain")


def test_docx_becomes_markdown_in_document_order():
    parsed = parse(make_docx(), DOCX)
    assert parsed.text_format == "markdown"
    assert parsed.text == (
        "# Deploy guide\n\n"
        "Push to railway to deploy.\n\n"
        "## Variables\n\n"
        "- Set the api key\n\n"
        "| Name | Value |\n| --- | --- |\n| MODE | a\\|b |\n\n"
        "After the table."
    )


def test_pdf_pages_are_joined_by_a_blank_line():
    parsed = parse(make_pdf("First page text", "Second page text"), "application/pdf")
    assert parsed.text_format == "plain"
    assert parsed.text == "First page text\n\nSecond page text"
    # 每页从第几个字开始: 第 2 页从空行之后开始
    assert parsed.pages == [0, len("First page text\n\n")]


def test_pages_without_text_point_at_the_next_page_with_text():
    # 第 2, 4 页是整页的图 (没有文字): 起点记成下一个有文字的位置, 查页码时不会落到空白页
    assert join_pages(["A", "", "B", ""]) == ("A\n\nB", [0, 3, 3, 4])


def test_pdf_without_text_is_unreadable():
    with pytest.raises(UnreadableContentError, match="scanned"):
        parse(blank_pdf(), "application/pdf")


@pytest.mark.parametrize("content_type", ["application/pdf", DOCX])
def test_corrupt_files_are_unreadable(content_type):
    data = b"%PDF-1.4 garbage" if content_type == "application/pdf" else b"PK\x03\x04x"
    with pytest.raises(UnreadableContentError):
        parse(data, content_type)


def test_formats_are_found_by_extension_and_checked_by_magic_bytes():
    pdf = by_extension(".PDF")
    assert pdf is not None and pdf.content_type == "application/pdf"
    assert pdf.looks_valid(make_pdf("x")) and not pdf.looks_valid(b"just text")
    assert by_extension(".doc") is None


# --------------------------接到上传, 索引, 查看页--------------------------


async def test_docx_is_indexed_and_shown_as_markdown(client, db):
    kb_id = await make_kb(client)
    r = await upload(client, kb_id, "guide.docx", make_docx())
    assert r.status_code == 201
    doc_id = r.json()["data"]["id"]
    assert r.json()["data"]["content_type"] == DOCX
    assert await run_worker(db)

    doc = await db.documents.find_one({"_id": ObjectId(doc_id)})
    assert doc["status"] == "ready"
    # 规范文本存了一份, 块的字符区间指向它
    stored = await db.document_texts.find_one({"_id": doc_id})
    assert stored["text_format"] == "markdown"
    for c in await db.child_chunks.find({"doc_id": doc_id}).to_list(None):
        assert stored["text"][c["char_start"] : c["char_end"]] == c["text"]

    r = await client.get(f"/documents/{doc_id}/content", headers=as_user(ALICE))
    content = r.json()["data"]
    assert content["text_format"] == "markdown"
    assert content["text"] == stored["text"]


async def test_viewer_reads_the_stored_text_not_the_file(client, db):
    kb_id = await make_kb(client)
    doc_id = (await upload(client, kb_id, "a.pdf", make_pdf("Hello pdf"))).json()["data"]["id"]
    assert await run_worker(db)
    # 换掉存下的文本: 查看页显示的是它, 说明没有重新解析原文件
    await db.document_texts.update_one({"_id": doc_id}, {"$set": {"text": "stored"}})

    r = await client.get(f"/documents/{doc_id}/content", headers=as_user(ALICE))
    assert r.json()["data"]["text"] == "stored"


async def test_a_text_file_renamed_to_pdf_is_rejected_at_upload(client):
    kb_id = await make_kb(client)
    r = await upload(client, kb_id, "fake.pdf", b"not really a pdf")
    assert r.status_code == 415


async def test_scanned_pdf_fails_with_a_clear_reason(client, db):
    kb_id = await make_kb(client)
    doc_id = (await upload(client, kb_id, "scan.pdf", blank_pdf())).json()["data"]["id"]
    assert await run_worker(db)

    doc = await db.documents.find_one({"_id": ObjectId(doc_id)})
    job = await db.jobs.find_one({"doc_id": doc_id})
    # 永久错误: 直接失败, 不浪费重试次数
    assert doc["status"] == "failed" and "scanned" in doc["error"]
    assert job["attempts"] == 1


async def test_parse_that_hangs_fails_instead_of_staying_processing(client, db, monkeypatch):
    """畸形文件让解析库卡住: 超时后按读不出来处理, 文档变成 failed, 不会永远停在 processing.
    (解析在子进程里: 0.05 秒连子进程都还没起来, 等同于「卡住了」; 超时的子进程被杀掉)"""
    from app.core.config import get_settings

    monkeypatch.setattr(get_settings(), "parse_timeout_seconds", 0.05)

    kb_id = await make_kb(client)
    doc_id = (await upload(client, kb_id, "a.pdf", make_pdf("Hello pdf"))).json()["data"]["id"]
    assert await run_worker(db)

    doc = await db.documents.find_one({"_id": ObjectId(doc_id)})
    job = await db.jobs.find_one({"doc_id": doc_id})
    # 同一个文件重试也会卡住: 永久错误, 不浪费重试次数
    assert doc["status"] == "failed" and "longer than" in doc["error"]
    assert job["attempts"] == 1


async def test_deleting_a_document_removes_its_text(client, db):
    kb_id = await make_kb(client)
    doc_id = (await upload(client, kb_id, "a.pdf", make_pdf("Hello pdf"))).json()["data"]["id"]
    assert await run_worker(db)

    r = await client.delete(f"/documents/{doc_id}", headers=as_user(ALICE))
    assert r.status_code == 204
    assert await db.document_texts.find_one({"_id": doc_id}) is None


async def test_pdf_page_starts_are_stored_and_returned(client, db):
    kb_id = await make_kb(client)
    pdf = make_pdf("Page one", "Page two")
    doc_id = (await upload(client, kb_id, "a.pdf", pdf)).json()["data"]["id"]
    assert await run_worker(db)

    content = (await client.get(f"/documents/{doc_id}/content", headers=as_user(ALICE))).json()
    assert content["data"]["pages"] == [0, len("Page one\n\n")]


async def test_original_file_is_served_inline_with_safe_headers(client, db):
    kb_id = await make_kb(client)
    pdf = make_pdf("Hello pdf")
    doc_id = (await upload(client, kb_id, "报告.pdf", pdf)).json()["data"]["id"]

    r = await client.get(f"/documents/{doc_id}/file", headers=as_user(ALICE))
    assert r.status_code == 200 and r.content == pdf
    assert r.headers["content-type"] == "application/pdf"
    assert r.headers["content-disposition"].startswith("inline; filename*=UTF-8''")
    assert r.headers["x-content-type-options"] == "nosniff"

    # 别人的私有知识库: 和查看文本一样, 当作不存在
    r = await client.get(f"/documents/{doc_id}/file", headers=as_user(BOB))
    assert r.status_code == 404


# - 在子进程里解析 (parse_isolated): 卡住或崩了只影响子进程 -


async def test_pdf_is_parsed_in_a_child_process_with_the_same_result():
    data = make_pdf("First page text", "Second page text")
    assert await parse_isolated(data, "application/pdf", timeout=30) == parse(data, "application/pdf")


async def test_a_corrupt_pdf_is_unreadable_not_a_crash():
    with pytest.raises(UnreadableContentError):
        await parse_isolated(b"%PDF-1.4 garbage", "application/pdf", timeout=30)


async def test_a_slow_parse_is_killed_at_the_timeout(monkeypatch):
    import asyncio

    started = []
    real = asyncio.create_subprocess_exec

    async def spy(*args, **kwargs):
        proc = await real(*args, **kwargs)
        started.append(proc)
        return proc

    monkeypatch.setattr(asyncio, "create_subprocess_exec", spy)
    with pytest.raises(UnreadableContentError, match="longer than"):
        await parse_isolated(make_pdf("x"), "application/pdf", timeout=0.001)
    assert started[0].returncode is not None  # 子进程被杀掉、收走了, 没有留在后台


async def test_plain_text_skips_the_child_process(monkeypatch):
    import asyncio

    async def no_process(*a, **k):
        raise AssertionError("md / txt should not start a process")

    monkeypatch.setattr(asyncio, "create_subprocess_exec", no_process)
    parsed = await parse_isolated(b"# Hi", "text/markdown", timeout=1)
    assert parsed.text == "# Hi"
