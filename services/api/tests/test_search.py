"""顶栏搜索 (GET /search): 只按名字和文件名找, 只在自己能用的知识库里, 不搜正文."""

from app.modules.public_libraries.services import build
from tests.conftest import ALICE, BOB, as_user, make_kb, run_worker, upload


async def test_finds_libraries_and_documents_by_title_not_by_text(client, db):
    kb = await make_kb(client, name="Biology notes")
    assert (await upload(client, kb, "Mitochondria summary.md", b"# Cells\n\nThe powerhouse word is only in the text.")).status_code == 201
    await run_worker(db)

    r = (await client.get("/search?q=bio", headers=as_user(ALICE))).json()["data"]
    assert [x["name"] for x in r["libraries"]] == ["Biology notes"] and r["libraries"][0]["public"] is False

    r = (await client.get("/search?q=MITOCHONDRIA", headers=as_user(ALICE))).json()["data"]
    assert [d["filename"] for d in r["documents"]] == ["Mitochondria summary.md"]
    assert r["documents"][0]["kb_name"] == "Biology notes"

    # 正文里的词搜不到 (正文用提问来查)
    r = (await client.get("/search?q=powerhouse", headers=as_user(ALICE))).json()["data"]
    assert r == {"libraries": [], "documents": []}


async def test_only_libraries_the_user_can_use(client, db):
    await make_kb(client, name="Alice private notes")
    pub = await build.create_library(
        db, name="Next.js 16 docs", description="", source_url="https://nextjs.org/docs", version="16",
        license_="MIT", license_url="https://github.com/vercel/next.js/blob/canary/license.md", tags=["frontend"],
    )  # fmt: skip
    # 别人的知识库搜不到; 没添加的公共库也搜不到
    r = (await client.get("/search?q=notes", headers=as_user(BOB))).json()["data"]
    assert r["libraries"] == []
    assert (await client.get("/search?q=next", headers=as_user(BOB))).json()["data"]["libraries"] == []
    # 添加以后能搜到, 带 public
    await client.put(f"/public-libraries/{pub.id}/membership", headers=as_user(BOB))
    hits = (await client.get("/search?q=next", headers=as_user(BOB))).json()["data"]["libraries"]
    assert hits == [{"id": pub.id, "name": "Next.js 16 docs", "public": True}]


async def test_empty_query_returns_nothing(client):
    r = (await client.get("/search?q=%20", headers=as_user(ALICE))).json()["data"]
    assert r == {"libraries": [], "documents": []}
