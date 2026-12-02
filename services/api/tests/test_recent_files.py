"""首页卡片上的文件名 (GET /recent-files): 自己每个知识库最新的几个, 新的在前, 别人的看不到."""

from app.modules.documents.services.documents import RECENT_FILES_PER_KB
from tests.conftest import ALICE, BOB, as_user, make_kb, upload


async def test_newest_files_per_library_and_only_your_own(client):
    bio = await make_kb(client, name="Biology")
    empty = await make_kb(client, name="Empty")
    for name in ("cells.md", "mitosis.md", "enzymes.md"):
        assert (await upload(client, bio, name, f"# {name}\n\nSome text.".encode())).status_code == 201

    r = (await client.get("/recent-files", headers=as_user(ALICE))).json()["data"]
    assert r == {bio: ["enzymes.md", "mitosis.md", "cells.md"]}
    assert empty not in r
    # 别人看不到 Alice 的文件名
    assert (await client.get("/recent-files", headers=as_user(BOB))).json()["data"] == {}


async def test_at_most_a_few_per_library(client):
    kb = await make_kb(client, name="Many")
    for i in range(RECENT_FILES_PER_KB + 2):
        await upload(client, kb, f"f{i}.md", f"# F{i}\n\ntext {i}".encode())
    names = (await client.get("/recent-files", headers=as_user(ALICE))).json()["data"][kb]
    assert len(names) == RECENT_FILES_PER_KB and names[0] == f"f{RECENT_FILES_PER_KB + 1}.md"
