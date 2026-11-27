"""网页导入的接口 (POST /knowledge-bases/{id}/documents/web) 和入库审核. 不联网 (抓取换成假的), 不调真审核接口."""

from datetime import UTC, datetime

import pytest
from app.core.config import get_settings
from app.llm import moderation
from app.llm.moderation import CLEAN, Verdict
from app.modules.documents.repositories import blobs
from app.modules.documents.services import web_import
from app.rag.web import FetchedPage, WebImportError
from tests.conftest import ALICE, BOB, as_user, make_kb, run_worker

URL = "https://docs.example.org/guide"


def fake_fetch(
    page: FetchedPage | None = None, error: WebImportError | None = None, calls: list | None = None
):
    async def fetch(url, **kw):
        if calls is not None:
            calls.append(url)
        if error:
            raise error
        assert page is not None
        return page

    return fetch


PAGE = FetchedPage(
    url=URL,
    final_url=URL,
    title="Guide: Getting started",
    markdown="# Getting started\n\nInstall the tool, then run it.",
    license="MIT",
    fetched_at=datetime(2026, 11, 27, tzinfo=UTC),
)


async def post(client, kb_id, url=URL, user=ALICE):
    return await client.post(
        f"/knowledge-bases/{kb_id}/documents/web", json={"url": url}, headers=as_user(user)
    )


async def test_import_saves_markdown_with_source(client, db, monkeypatch):
    monkeypatch.setattr(web_import, "fetch_page", fake_fetch(PAGE))
    kb = await make_kb(client)
    r = await post(client, kb)
    assert r.status_code == 201
    doc = r.json()["data"]
    assert doc["filename"] == "Guide Getting started.md"
    assert doc["content_type"] == "text/markdown"
    assert doc["source"]["url"] == URL and doc["source"]["license"] == "MIT"
    stored = (await blobs.store().load(db, doc["id"])).decode()
    assert stored.startswith(f"> Source: {URL}\n\n# Getting started")  # 正文开头写明来源

    # 同一个网页再导一次: 认出是同一份 (按内容查重), 不新建
    again = await post(client, kb)
    assert again.status_code == 200 and again.json()["data"]["id"] == doc["id"]


async def test_refused_page_says_why(client, monkeypatch):
    monkeypatch.setattr(
        web_import, "fetch_page", fake_fetch(error=WebImportError("robots", "disallowed"))
    )
    kb = await make_kb(client)
    r = await post(client, kb)
    assert r.status_code == 422
    assert r.json()["details"]["reason"] == "robots"


async def test_someone_elses_library_is_not_fetched(client, monkeypatch):
    calls: list[str] = []
    monkeypatch.setattr(web_import, "fetch_page", fake_fetch(PAGE, calls=calls))
    kb = await make_kb(client, user=ALICE)
    r = await post(client, kb, user=BOB)
    assert r.status_code == 404
    assert calls == []  # 不替别人的知识库发请求


async def test_daily_limit(client, monkeypatch):
    monkeypatch.setattr(web_import, "fetch_page", fake_fetch(PAGE))
    monkeypatch.setattr(get_settings(), "web_imports_per_day", 1)
    kb = await make_kb(client)
    assert (await post(client, kb)).status_code == 201
    r = await post(client, kb)
    assert r.status_code == 422 and r.json()["details"]["reason"] == "daily_limit"


class FakeModerator:
    def __init__(self, verdict: Verdict) -> None:
        self.verdict = verdict
        self.texts: list[str] = []

    async def check_texts(self, texts):
        self.texts.extend(texts)
        return self.verdict

    async def check_images(self, images):
        return CLEAN


@pytest.fixture
def moderator(monkeypatch):
    def use(verdict: Verdict) -> FakeModerator:
        m = FakeModerator(verdict)
        monkeypatch.setattr(moderation, "get_moderator", lambda: m)
        return m

    return use


async def test_illegal_content_rejected_and_deleted(client, db, moderator):
    from tests.conftest import upload

    m = moderator(Verdict(illegal=True, category="sexual/minors", index=0))
    kb = await make_kb(client)
    doc_id = (await upload(client, kb, "bad.md", b"# some text")).json()["data"]["id"]
    await run_worker(db)
    r = await client.get(f"/documents/{doc_id}", headers=as_user(ALICE))
    assert r.json()["data"]["status"] == "failed"
    assert "isn't allowed" in r.json()["data"]["error"]
    assert await blobs.store().load(db, doc_id) is None  # 原文件删掉了
    assert await db["child_chunks"].count_documents({"doc_id": doc_id}) == 0  # 一个块都没进库
    assert m.texts  # 确实审核过


async def test_clean_content_indexed_as_usual(client, db, moderator):
    from tests.conftest import upload

    moderator(CLEAN)
    kb = await make_kb(client)
    doc_id = (
        await upload(client, kb, "ok.md", b"# Battle of Stalingrad\n\nA history lesson.")
    ).json()["data"]["id"]
    await run_worker(db)
    r = await client.get(f"/documents/{doc_id}", headers=as_user(ALICE))
    assert r.json()["data"]["status"] == "ready"
