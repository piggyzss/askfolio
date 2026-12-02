"""公共知识库 (docs/ideas/rag/web-docs-source.md「公共知识库」): 平台建库和更新, 用户添加 / 移除, 能不能用, 各人的记录各管各的.

建库不联网: import_pages 注入假的「找页」和「取页」.
"""

from datetime import UTC, datetime

import pytest
from app.core.config import get_settings
from app.core.errors import ErrorCode
from app.modules.public_libraries.schemas import FetchPlan
from app.modules.public_libraries.services import build
from app.rag.web import FetchedPage, WebImportError
from app.rag.web.site import SitePages
from tests.ask_helpers import ask, parse_sse
from tests.conftest import ALICE, BOB, FakeEmbedder, FakeLLM, as_user, make_kb, run_worker, upload


def page(url: str, text: str) -> FetchedPage:
    return FetchedPage(
        url=url, final_url=url, title=url.rsplit("/", 1)[-1], markdown=text, license="MIT",
        fetched_at=datetime.now(UTC),
    )  # fmt: skip


def site(pages: dict[str, str], *, truncated: bool = False, skip: dict[str, str] | None = None):
    """假的文档站: (找页, 取页). skip: 这些网址取的时候说「网站不让」."""
    skip = skip or {}

    async def find(root: str, limit: int) -> SitePages:
        return SitePages("llms_txt", list(pages) + list(skip), truncated)

    async def fetch(url: str) -> FetchedPage:
        if url in skip:
            raise WebImportError(skip[url])
        return page(url, pages[url])

    return find, fetch


async def make_library(db, name="Next.js 15 docs", **kw) -> str:
    kb = await build.create_library(
        db,
        name=name,
        description=kw.get("description", "The official docs"),
        source_url="https://nextjs.org/docs",
        version="15.1",
        license_="MIT",
        license_url="https://github.com/vercel/next.js/blob/canary/license.md",
        tags=kw.get("tags", ["frontend"]),
    )
    return kb.id


async def import_site(db, kb_id, pages, **kw):
    find, fetch = site(pages, **kw)
    return await build.import_pages(db, kb_id, delay=0, find=find, fetch=fetch, retry_delay=0)


# ---------- 建库 ----------


async def test_only_allowed_licenses_and_known_tags(client, db):
    with pytest.raises(build.BuildError, match="not allowed"):
        await build.create_library(
            db, name="x", description="", source_url="https://a.dev", version="1",
            license_="CC-BY-NC-4.0", license_url="https://a.dev/license", tags=[],
        )  # fmt: skip
    with pytest.raises(build.BuildError, match="evidence"):
        build.check_license("MIT", "see repo")
    with pytest.raises(build.BuildError, match="unknown tags"):
        await make_library(db, tags=["gaming"])
    kb_id = await make_library(db)
    kb = await db["knowledge_bases"].find_one({"name": "Next.js 15 docs"})
    assert str(kb["_id"]) == kb_id
    assert kb["owner_id"] == get_settings().public_library_owner and kb["visibility"] == "public"
    assert kb["catalog"]["license"] == "MIT" and kb["catalog"]["tags"] == ["frontend"]


async def test_import_then_update_adds_changes_and_removes(client, db):
    kb_id = await make_library(db)
    a, b, c = (f"https://nextjs.org/docs/{p}" for p in ("routing", "caching", "old"))
    r = await import_site(db, kb_id, {a: "# Routing\n\nv1", b: "# Caching", c: "# Old"})
    assert sorted(r.added) == sorted([a, b, c]) and r.method == "llms_txt"

    # 第二次: a 变了, b 没变, c 没了, 多了一页网站不让抓的
    blocked = "https://nextjs.org/docs/private"
    r = await import_site(
        db, kb_id, {a: "# Routing\n\nv2", b: "# Caching"}, skip={blocked: "robots"}
    )
    assert r.updated == [a] and r.unchanged == [b] and r.removed == [c]
    assert r.skipped == {blocked: "robots"}
    docs = [d async for d in db["documents"].find({"kb_id": kb_id, "deleted": False})]
    assert sorted(d["source"]["url"] for d in docs) == sorted([a, b])

    # 截断了 (页数到上限) 时, 没列到的页不删
    r = await import_site(db, kb_id, {a: "# Routing\n\nv2"}, truncated=True)
    assert r.removed == [] and r.unchanged == [a]


async def test_frozen_library_is_not_updated(client, db):
    old, new = await make_library(db, name="Next 14"), await make_library(db, name="Next 15")
    await build.freeze(db, old, new)
    with pytest.raises(build.BuildError, match="frozen"):
        await import_site(db, old, {})
    r = await client.get(f"/public-libraries/{old}", headers=as_user(ALICE))
    assert r.json()["data"]["catalog"]["frozen"] is True
    assert r.json()["data"]["catalog"]["newer_id"] == new


# ---------- 目录、添加、移除 ----------


async def test_catalog_lists_all_with_added_first(client, db):
    nxt = await make_library(db, name="Next.js 15 docs", tags=["frontend", "javascript"])
    await make_library(
        db, name="Django 5 docs", description="Python web framework", tags=["python", "backend"]
    )
    r = await client.get("/public-libraries", headers=as_user(ALICE))
    data = r.json()["data"]
    assert [i["name"] for i in data["items"]] == ["Django 5 docs", "Next.js 15 docs"]
    assert "frontend" in data["tags"] and data["added"] == 0 and data["limit"] == 3

    await client.put(f"/public-libraries/{nxt}/membership", headers=as_user(ALICE))
    data = (await client.get("/public-libraries", headers=as_user(ALICE))).json()["data"]
    assert [(i["name"], i["added"]) for i in data["items"]] == [
        ("Next.js 15 docs", True),
        ("Django 5 docs", False),
    ]
    assert data["added"] == 1
    # 搜索和标签筛选在前端 (packages/core 的 filterLibraries, 有自己的单元测试)
    # 用户自己的知识库不在目录里, 公共库也不在首页的「公开知识库」里
    await make_kb(client, name="mine")
    assert all(i["name"] != "mine" for i in data["items"])
    assert (await client.get("/knowledge-bases/public", headers=as_user(BOB))).json()["data"][
        "items"
    ] == []


async def test_add_has_a_limit_with_the_shared_quota_shape(client, db, monkeypatch):
    monkeypatch.setattr(get_settings(), "public_libraries_free", 2)
    ids = [await make_library(db, name=f"Lib {i}") for i in range(3)]
    for kb_id in ids[:2]:
        assert (
            await client.put(f"/public-libraries/{kb_id}/membership", headers=as_user(ALICE))
        ).status_code == 200
    # 重复添加不算
    assert (
        await client.put(f"/public-libraries/{ids[0]}/membership", headers=as_user(ALICE))
    ).status_code == 200
    r = await client.put(f"/public-libraries/{ids[2]}/membership", headers=as_user(ALICE))
    assert r.status_code == 429 and r.json()["code"] == ErrorCode.PUBLIC_LIBRARY_LIMIT
    assert r.json()["details"]["quota"] == {
        "kind": "public_libraries",
        "limit": 2,
        "used": 2,
        "resets_at": None,
    }
    # 移除一个就能加了
    await client.delete(f"/public-libraries/{ids[0]}/membership", headers=as_user(ALICE))
    assert (
        await client.put(f"/public-libraries/{ids[2]}/membership", headers=as_user(ALICE))
    ).status_code == 200
    added = (await client.get("/public-libraries/added", headers=as_user(ALICE))).json()["data"]
    assert {i["id"] for i in added} == {ids[1], ids[2]}


async def test_a_user_kb_id_is_not_a_public_library(client, db):
    kb_id = await make_kb(client)
    assert (
        await client.put(f"/public-libraries/{kb_id}/membership", headers=as_user(BOB))
    ).status_code == 404
    assert (await client.get(f"/public-libraries/{kb_id}", headers=as_user(BOB))).status_code == 404


# ---------- 能不能用 ----------


async def test_must_add_before_asking_but_can_browse(client, db, use_llm, use_embedder):
    use_embedder(FakeEmbedder())
    use_llm(FakeLLM(["Use a Server Component."]))
    kb_id = await make_library(db)
    await import_site(
        db,
        kb_id,
        {"https://nextjs.org/docs/data": "# Data fetching\n\nFetch data in a Server Component."},
    )
    assert await run_worker(db)

    # 不添加: 能看文档列表, 不能问、不能练
    docs = await client.get(f"/knowledge-bases/{kb_id}/documents", headers=as_user(BOB))
    assert docs.status_code == 200 and len(docs.json()["data"]["items"]) == 1
    r = await ask(client, kb_id, "How to fetch data?", user=BOB)
    assert r.status_code == 403 and r.json()["code"] == ErrorCode.PUBLIC_LIBRARY_NOT_ADDED
    learn = await client.get(f"/knowledge-bases/{kb_id}/learn", headers=as_user(BOB))
    assert learn.status_code in (403, 404)

    # 添加后能问; 检索按内容的主人 (平台) 查, 找得到平台的段落
    await client.put(f"/public-libraries/{kb_id}/membership", headers=as_user(BOB))
    r = await ask(client, kb_id, "fetch data in a server component", user=BOB)
    assert r.status_code == 200
    sources = parse_sse(r.text)[0][1]["items"]
    assert [s["filename"] for s in sources] == ["data.md"]
    # 写不了: 上传、删除都是 404 (只有主人能写)
    assert (await upload(client, kb_id, "x.md", b"# x", user=BOB)).status_code == 404


async def test_remove_keeps_records_unless_asked_to_erase(client, db, use_llm):
    use_llm(FakeLLM(["ok"]))
    kb_id = await make_library(db)
    await import_site(db, kb_id, {"https://nextjs.org/docs/a": "# A\n\ntext"})
    assert await run_worker(db)
    await client.put(f"/public-libraries/{kb_id}/membership", headers=as_user(BOB))
    await ask(client, kb_id, "q1", user=BOB)
    assert await db["ask_history"].count_documents({"owner_id": BOB, "kb_id": kb_id}) == 1

    # 移除: 记录还在; 重新添加, 历史回来
    r = await client.delete(f"/public-libraries/{kb_id}/membership", headers=as_user(BOB))
    assert r.status_code == 204
    assert await db["ask_history"].count_documents({"owner_id": BOB, "kb_id": kb_id}) == 1
    assert (await ask(client, kb_id, "q", user=BOB)).status_code == 403
    await client.put(f"/public-libraries/{kb_id}/membership", headers=as_user(BOB))
    hist = await client.get(f"/knowledge-bases/{kb_id}/history", headers=as_user(BOB))
    assert hist.status_code == 200 and hist.json()["data"]["total"] == 1

    # 移除并删除记录: Bob 的没了, 库和文档还在 (大家共用)
    r = await client.delete(
        f"/public-libraries/{kb_id}/membership?erase_records=true", headers=as_user(BOB)
    )
    assert r.status_code == 204
    assert await db["ask_history"].count_documents({"owner_id": BOB, "kb_id": kb_id}) == 0
    assert await db["library_members"].count_documents({"user_id": BOB}) == 0
    assert await db["documents"].count_documents({"kb_id": kb_id, "deleted": False}) == 1


async def test_each_member_sees_only_their_own_history(client, db, use_llm):
    use_llm(FakeLLM(["ok"]))
    kb_id = await make_library(db)
    await import_site(db, kb_id, {"https://nextjs.org/docs/a": "# A\n\ntext"})
    assert await run_worker(db)
    for user in (ALICE, BOB):
        await client.put(f"/public-libraries/{kb_id}/membership", headers=as_user(user))
    await ask(client, kb_id, "alice question", user=ALICE)
    await ask(client, kb_id, "bob question", user=BOB)
    for user, mine in ((ALICE, "alice question"), (BOB, "bob question")):
        items = (
            await client.get(f"/knowledge-bases/{kb_id}/history", headers=as_user(user))
        ).json()["data"]["items"]
        assert [i["question"] for i in items] == [mine]


async def test_preview_counts_pages_and_estimates_size_without_storing(client, db):
    pages = {f"https://a.dev/docs/{i}": "x" * (100 * (i + 1)) for i in range(4)}
    find, fetch = site(pages, skip={"https://a.dev/docs/blocked": "robots"})
    p = await build.preview("https://a.dev/docs", sample=3, find=find, fetch=fetch)
    assert p.method == "llms_txt" and p.found == 5 and p.sampled == 3
    assert p.avg_chars == 200 and p.est_chars == 1000
    assert await db["knowledge_bases"].count_documents({}) == 0


async def test_attribution_share_alike_and_fetch_plan_are_stored(client, db):
    kb = await build.create_library(
        db, name="Wiki ML", description="", source_url="https://en.wikipedia.org/wiki/Outline_of_machine_learning",
        version="2026-12", license_="CC-BY-SA-4.0", license_url="https://en.wikipedia.org/wiki/Wikipedia:Copyrights",
        tags=["ai"], attribution="From Wikipedia, CC BY-SA 4.0",
        plan=FetchPlan(index_pages=["https://en.wikipedia.org/wiki/Outline_of_machine_learning"], prefix="https://en.wikipedia.org/wiki"),
    )  # fmt: skip
    assert kb.catalog and kb.catalog.share_alike
    assert (await build.get_plan(db, kb.id)).prefix == "https://en.wikipedia.org/wiki"
    data = (await client.get(f"/public-libraries/{kb.id}", headers=as_user(ALICE))).json()["data"]
    assert (
        data["catalog"]["attribution"] == "From Wikipedia, CC BY-SA 4.0"
        and data["catalog"]["share_alike"] is True
    )
    assert "fetch_plan" not in data and "fetch_plan" not in data["catalog"]  # 抓取设置只给建库命令用
    assert (await make_library(db)) and not (
        await db["knowledge_bases"].find_one({"name": "Next.js 15 docs"})
    )["catalog"]["share_alike"]


async def test_excluded_text_is_skipped(client, db):
    kb = await build.create_library(
        db, name="VOA", description="", source_url="https://learningenglish.voanews.com/", version="2026",
        license_="public-domain", license_url="https://learningenglish.voanews.com/p/6021.html", tags=["language"],
        plan=FetchPlan(exclude_text=[r"\b(Associated Press|Reuters|AFP)\b"]),
    )  # fmt: skip
    ok, wire = (
        "https://learningenglish.voanews.com/a/1.html",
        "https://learningenglish.voanews.com/a/2.html",
    )
    r = await import_site(
        db,
        kb.id,
        {ok: "# Lesson\n\nWritten by VOA staff.", wire: "# News\n\nAdapted from a Reuters report."},
    )
    assert r.added == [ok] and r.skipped == {wire: "excluded"}


async def test_transient_failures_are_retried_once(client, db):
    kb_id = await make_library(db)
    url = "https://nextjs.org/docs/a"
    calls: list[str] = []

    async def find(root: str, limit: int) -> SitePages:
        return SitePages("llms_txt", [url, "https://nextjs.org/docs/no"], False)

    async def fetch(u: str) -> FetchedPage:
        calls.append(u)
        if u.endswith("/no"):
            raise WebImportError("robots")  # 网站说「不」: 不再试
        if calls.count(u) == 1:
            raise WebImportError("robots_unavailable")  # 第一次抖了一下
        return page(u, "# A")

    r = await build.import_pages(db, kb_id, delay=0, find=find, fetch=fetch, retry_delay=0)
    assert r.added == [url] and r.skipped == {"https://nextjs.org/docs/no": "robots"}
    assert calls.count(url) == 2 and calls.count("https://nextjs.org/docs/no") == 1


def test_fetch_plan_takes_one_way_to_find_pages():
    with pytest.raises(ValueError):
        FetchPlan(index_pages=["https://a.dev/list"], urls=["https://a.dev/1"])
    with pytest.raises(ValueError):
        FetchPlan(prefix="https://a.dev/a")  # prefix 只配 index_pages


async def test_curated_list_imports_exactly_those_pages_and_set_plan_drops_the_rest(client, db):
    """精选清单 (维基专题): 不联网找页, 就收清单上的; 换清单再导入, 不在新清单里的删掉."""
    a, b, c = (f"https://en.wikipedia.org/wiki/{t}" for t in ("Overfitting", "Perceptron", "Outline"))
    kb = await build.create_library(
        db, name="Wiki ML", description="", source_url="https://en.wikipedia.org/wiki/Machine_learning",
        version="2026-12", license_="CC-BY-SA-4.0", license_url="https://en.wikipedia.org/wiki/Wikipedia:Copyrights",
        tags=["ai"], plan=FetchPlan(urls=[a, c, a]),
    )  # fmt: skip

    async def fetch(url: str) -> FetchedPage:
        return page(url, f"# {url.rsplit('/', 1)[-1]}\n\nArticle text about {url}.")

    r = await build.import_pages(db, kb.id, delay=0, fetch=fetch, retry_delay=0)
    assert r.method == "list" and r.added == [a, c]
    await build.set_plan(db, kb.id, FetchPlan(urls=[a, b]))
    r = await build.import_pages(db, kb.id, delay=0, fetch=fetch, retry_delay=0)
    assert r.unchanged == [a] and r.added == [b] and r.removed == [c]


async def test_delisted_library_frees_its_slot(client, db, monkeypatch):
    """公共库下架 (平台删掉): 不再显示、不占上限, 添加记录随删除通知一起清掉."""
    from app.modules.knowledge_bases import service as kb_service

    monkeypatch.setattr(get_settings(), "public_libraries_free", 1)
    gone = await make_library(db, name="Old docs")
    other = await make_library(db, name="New docs")
    await client.put(f"/public-libraries/{gone}/membership", headers=as_user(ALICE))
    await kb_service.delete(db, get_settings().public_library_owner, gone)

    assert (await client.get("/public-libraries/added", headers=as_user(ALICE))).json()["data"] == []
    r = await client.put(f"/public-libraries/{other}/membership", headers=as_user(ALICE))
    assert r.status_code == 200
    assert await db["library_members"].count_documents({"kb_id": gone}) == 0


async def test_switched_off_hides_the_catalog(client, db, monkeypatch):
    kb_id = await make_library(db)
    monkeypatch.setattr(get_settings(), "public_libraries_enabled", False)
    data = (await client.get("/public-libraries", headers=as_user(ALICE))).json()["data"]
    assert data["items"] == []
    r = await client.put(f"/public-libraries/{kb_id}/membership", headers=as_user(ALICE))
    assert r.status_code == 404
    config = (await client.get("/app/config")).json()["data"]
    assert config["features"]["public_libraries"] is False


async def test_platform_builds_are_not_held_by_the_per_user_storage_limit(client, db, monkeypatch):
    """每人的存储上限 (30 份) 管用户; 平台建公共库一个库就有几百页, 不能被它挡住."""
    monkeypatch.setattr(get_settings(), "max_documents_per_user", 1)
    kb_id = await make_library(db)
    pages = {f"https://nextjs.org/docs/{i}": f"# Page {i}\n\nText {i}." for i in range(3)}
    r = await import_site(db, kb_id, pages)
    assert sorted(r.added) == sorted(pages) and r.skipped == {}
