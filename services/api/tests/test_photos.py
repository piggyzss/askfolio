"""拍照上传 (docs/ideas/rag/photo-upload.md): 一页一页识别 → 逐页确认 → 拼成文档 → 索引.

识别用假的 Transcriber (不调 Gemini); 照片用 Pillow 当场画一张 (有字的清楚照片 / 糊掉的照片).
"""

import io

import pytest
from app.core.config import get_settings
from app.llm import vision
from app.llm.types import Completion
from app.modules.documents.photos.service import PHOTOS_CONTENT_TYPE, join_pages
from PIL import Image, ImageDraw, ImageFilter
from tests.conftest import ALICE, BOB, as_user, make_kb, run_worker


def photo(text: str = "Light reactions", *, blur: float = 0, fmt: str = "JPEG") -> bytes:
    """一页「照片」: 白纸上几十行字. blur > 0 就是糊的."""
    img = Image.new("RGB", (1200, 1600), "white")
    d = ImageDraw.Draw(img)
    for i in range(30):
        d.text((60, 40 + i * 50), f"{text} line {i}", fill="black", font_size=36)
    if blur:
        img = img.filter(ImageFilter.GaussianBlur(blur))
    out = io.BytesIO()
    img.save(out, fmt)
    return out.getvalue()


class FakeTranscriber:
    """按顺序吐出剧本里的文字 (原样输出 + finish_reason), 记下被调了几次."""

    def __init__(self, outputs: list[str] | None = None, finish: str = "stop") -> None:
        self.outputs = list(outputs or [])
        self.finish = finish
        self.calls = 0

    async def transcribe(self, image: bytes, mime: str) -> vision.Transcript:
        assert mime == "image/jpeg" and image[:3] == b"\xff\xd8\xff"  # 服务端已经统一成 JPEG
        self.calls += 1
        raw = self.outputs.pop(0) if self.outputs else f"# Page {self.calls}\n\nText of page {self.calls}."
        return vision.Transcript(raw, self.finish, Completion("gemini-test", self.finish, 500, 120))


@pytest.fixture
def transcriber(monkeypatch):
    fake = FakeTranscriber()
    monkeypatch.setattr(vision, "get_transcriber", lambda: fake)
    return fake


async def add_page(client, kb_id, data: bytes, *, user=ALICE):
    return await client.post(
        f"/knowledge-bases/{kb_id}/photo-pages",
        files={"file": ("page.jpg", data, "image/jpeg")},
        headers=as_user(user),
    )


async def confirm(client, kb_id, pages, *, title="Biology handout", user=ALICE):
    return await client.post(
        f"/knowledge-bases/{kb_id}/documents/photos",
        json={"title": title, "pages": pages},
        headers=as_user(user),
    )


# - 纯函数 -


def test_join_pages_records_where_each_page_starts():
    parsed = join_pages(["# One\n\nfirst", "second", "third"])
    assert parsed.text == "# One\n\nfirst\n\nsecond\n\nthird"
    assert parsed.pages == [0, 14, 22]
    assert [parsed.text[s : s + 5] for s in parsed.pages] == ["# One", "secon", "third"]
    assert parsed.text_format == "markdown"


def test_check_accepts_text_and_strips_code_fences():
    assert vision.check("```markdown\n# Title\n\nBody\n```", "stop") == "# Title\n\nBody"


@pytest.mark.parametrize(
    ("raw", "finish", "reason"),
    [
        ("NO_TEXT", "stop", "no_text"),
        ("   ", "stop", "no_text"),
        ("half a page", "length", "too_long"),
        ("\n".join(["the same line again"] * 12), "stop", "looping"),
    ],
)
def test_check_rejects_output_we_cannot_trust(raw, finish, reason):
    with pytest.raises(vision.PhotoUnreadableError) as e:
        vision.check(raw, finish)
    assert e.value.details["reason"] == reason


def test_table_separator_rows_are_not_looping():
    table = "| a | b |\n|---|---|\n" + "\n".join(f"| {i} | x |" for i in range(20))
    assert not vision.looks_looping(table)


# - 识别一页 -


async def test_page_is_transcribed_and_charged_to_the_user(client, db, transcriber):
    kb_id = await make_kb(client)
    r = await add_page(client, kb_id, photo())
    assert r.status_code == 201
    page = r.json()["data"]
    assert page["text"] == "# Page 1\n\nText of page 1."
    assert page["width"] <= 2000 and page["height"] <= 2000
    usage = await db["llm_usage"].find_one({"step": "photo"})
    assert usage is not None and usage["user_id"] == ALICE


async def test_same_photo_twice_is_not_transcribed_again(client, transcriber):
    kb_id = await make_kb(client)
    data = photo()
    first = (await add_page(client, kb_id, data)).json()["data"]
    second = (await add_page(client, kb_id, data)).json()["data"]
    assert first["id"] == second["id"]
    assert transcriber.calls == 1


async def test_png_is_accepted_and_stored_as_jpeg(client, db, transcriber):
    kb_id = await make_kb(client)
    assert (await add_page(client, kb_id, photo(fmt="PNG"))).status_code == 201
    row = await db["photo_pages"].find_one({})
    assert bytes(row["data"])[:3] == b"\xff\xd8\xff"


async def test_blurry_photo_is_rejected_without_calling_the_model(client, transcriber, monkeypatch):
    monkeypatch.setattr(get_settings(), "photo_min_sharpness", 200.0)
    kb_id = await make_kb(client)
    r = await add_page(client, kb_id, photo(blur=6))
    assert r.status_code == 422
    assert r.json()["code"] == 4220202
    assert r.json()["details"]["sharpness"] < 200
    assert transcriber.calls == 0


async def test_not_an_image_is_415(client, transcriber):
    kb_id = await make_kb(client)
    r = await add_page(client, kb_id, b"%PDF-1.4 not a photo")
    assert r.status_code == 415
    assert r.json()["code"] == 4150202


async def test_untrustworthy_output_is_422_but_still_charged(client, db, transcriber):
    transcriber.outputs = ["NO_TEXT"]
    kb_id = await make_kb(client)
    r = await add_page(client, kb_id, photo())
    assert r.status_code == 422
    assert r.json()["code"] == 4220203
    assert await db["llm_usage"].count_documents({"step": "photo"}) == 1
    assert await db["photo_pages"].count_documents({}) == 0


async def test_daily_page_limit(client, transcriber, monkeypatch):
    monkeypatch.setattr(get_settings(), "photo_pages_per_day", 1)
    kb_id = await make_kb(client)
    assert (await add_page(client, kb_id, photo("one"))).status_code == 201
    r = await add_page(client, kb_id, photo("two"))
    assert r.status_code == 429
    assert r.json()["code"] == 4290201


async def test_off_switch_is_503(client, transcriber, monkeypatch):
    monkeypatch.setattr(get_settings(), "photo_upload_enabled", False)
    kb_id = await make_kb(client)
    r = await add_page(client, kb_id, photo())
    assert r.status_code == 503
    assert r.json()["code"] == 5030201


async def test_cannot_add_pages_to_someone_elses_kb(client, transcriber):
    kb_id = await make_kb(client)
    assert (await add_page(client, kb_id, photo(), user=BOB)).status_code == 404
    assert transcriber.calls == 0


# - 确认 → 文档 → 索引 -


async def test_confirmed_pages_become_a_document_with_page_starts(client, db, transcriber):
    kb_id = await make_kb(client)
    p1 = (await add_page(client, kb_id, photo("one"))).json()["data"]
    p2 = (await add_page(client, kb_id, photo("two"))).json()["data"]
    # 用户改了第二页的一个字; 顺序按确认时给的来
    r = await confirm(client, kb_id, [{"id": p1["id"], "text": p1["text"]}, {"id": p2["id"], "text": "Edited page two."}])
    assert r.status_code == 201
    doc = r.json()["data"]
    assert doc["content_type"] == PHOTOS_CONTENT_TYPE
    assert doc["filename"] == "Biology handout"
    assert doc["status"] == "pending"

    calls_before = transcriber.calls
    assert await run_worker(db) is True
    assert transcriber.calls == calls_before  # 索引不重新识别

    doc = (await client.get(f"/documents/{doc['id']}", headers=as_user(ALICE))).json()["data"]
    assert doc["status"] == "ready"
    content = (await client.get(f"/documents/{doc['id']}/content", headers=as_user(ALICE))).json()["data"]
    assert content["text"] == "# Page 1\n\nText of page 1.\n\nEdited page two."
    assert content["text_format"] == "markdown"
    assert content["pages"] == [0, len("# Page 1\n\nText of page 1.") + 2]

    image = await client.get(f"/documents/{doc['id']}/photos/2", headers=as_user(ALICE))
    assert image.status_code == 200 and image.headers["content-type"] == "image/jpeg"
    assert (await client.get(f"/documents/{doc['id']}/photos/3", headers=as_user(ALICE))).status_code == 404
    assert (await client.get(f"/documents/{doc['id']}/file", headers=as_user(ALICE))).status_code == 404
    assert (await client.get(f"/documents/{doc['id']}/photos/1", headers=as_user(BOB))).status_code == 404


async def test_confirming_the_same_pages_twice_returns_the_same_document(client, transcriber):
    kb_id = await make_kb(client)
    p = (await add_page(client, kb_id, photo())).json()["data"]
    first = await confirm(client, kb_id, [{"id": p["id"], "text": p["text"]}])
    second = await confirm(client, kb_id, [{"id": p["id"], "text": p["text"]}])
    # 第二次: 这页已经属于第一份文档了, 不能再拿来拼新的
    assert first.status_code == 201
    assert second.status_code == 404
    assert second.json()["code"] == 4040202


async def test_pages_must_be_your_own_drafts_in_this_kb(client, transcriber):
    kb_id = await make_kb(client)
    other_kb = await make_kb(client, name="other")
    p = (await add_page(client, kb_id, photo())).json()["data"]
    assert (await confirm(client, other_kb, [{"id": p["id"], "text": "x"}])).status_code == 404
    bob_kb = await make_kb(client, user=BOB)
    assert (await confirm(client, bob_kb, [{"id": p["id"], "text": "x"}], user=BOB)).status_code == 404
    assert (await confirm(client, kb_id, [{"id": "not-an-id", "text": "x"}])).status_code == 404


async def test_all_empty_pages_are_rejected(client, transcriber):
    kb_id = await make_kb(client)
    p = (await add_page(client, kb_id, photo())).json()["data"]
    r = await confirm(client, kb_id, [{"id": p["id"], "text": "   "}])
    assert r.status_code == 422


async def test_deleting_the_document_soft_deletes_its_photos(client, db, transcriber):
    kb_id = await make_kb(client)
    p = (await add_page(client, kb_id, photo())).json()["data"]
    doc_id = (await confirm(client, kb_id, [{"id": p["id"], "text": p["text"]}])).json()["data"]["id"]
    assert (await client.delete(f"/documents/{doc_id}", headers=as_user(ALICE))).status_code == 204
    row = await db["photo_pages"].find_one({"doc_id": doc_id})
    assert row["deleted"] is True and row["deleted_at"] is not None


async def test_deleting_the_kb_soft_deletes_its_photos(client, db, transcriber):
    """删知识库走的是另一条路 (documents.api.delete_for_kb → 原件存储): 照片也要跟着删."""
    kb_id = await make_kb(client)
    p = (await add_page(client, kb_id, photo())).json()["data"]
    doc_id = (await confirm(client, kb_id, [{"id": p["id"], "text": p["text"]}])).json()["data"]["id"]
    assert (await client.delete(f"/knowledge-bases/{kb_id}", headers=as_user(ALICE))).status_code == 204
    row = await db["photo_pages"].find_one({"doc_id": doc_id})
    assert row["deleted"] is True
