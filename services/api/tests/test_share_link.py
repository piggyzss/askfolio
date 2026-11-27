"""分享链接 (docs/ideas/account/share-link.md): 主人生成一个链接, 登录的人打开就成了读者.

读者能读 (知识库、文档列表、学习总览), 不能写 (上传、删除、改设置、提问); 停止分享后链接作废, 读者也看不到了.
"""

import pytest
from app.core.config import get_settings
from app.core.errors import ErrorCode
from tests.conftest import ALICE, BOB, as_user, code, make_kb, upload

CAROL = "github:3"


@pytest.fixture(autouse=True)
def share_links_on(client, monkeypatch) -> None:
    """分享链接默认关着 (config.share_links_enabled); 这个文件测的是打开时的行为."""
    monkeypatch.setattr(get_settings(), "share_links_enabled", True)


async def share(client, kb_id: str) -> str:
    r = await client.post(f"/knowledge-bases/{kb_id}/share", headers=as_user(ALICE))
    assert r.status_code == 200
    return str(r.json()["data"]["token"])


async def join(client, token: str, user: str = BOB):
    return await client.post(f"/shares/{token}/join", headers=as_user(user))


async def test_a_reader_can_read_but_not_write(client, use_llm) -> None:
    kb = await make_kb(client)
    await upload(client, kb)
    token = await share(client, kb)
    # 加入之前: 和别人的私有知识库一样, 404
    assert await code(client.get(f"/knowledge-bases/{kb}", headers=as_user(BOB))) == 404

    r = await join(client, token)
    assert r.status_code == 200 and r.json()["data"]["id"] == kb
    bob = as_user(BOB)
    assert await code(client.get(f"/knowledge-bases/{kb}", headers=bob)) == 200
    assert await code(client.get(f"/knowledge-bases/{kb}/documents", headers=bob)) == 200
    assert await code(client.get(f"/knowledge-bases/{kb}/learn", headers=bob)) == 200
    shared = (await client.get("/knowledge-bases/shared", headers=bob)).json()["data"]["items"]
    assert [k["id"] for k in shared] == [kb]

    # 写操作一律 404 (和私有知识库一样不泄露)
    assert await code(upload(client, kb, user=BOB)) == 404
    assert await code(client.delete(f"/knowledge-bases/{kb}", headers=bob)) == 404
    assert (
        await code(client.patch(f"/knowledge-bases/{kb}", json={"name": "x"}, headers=bob)) == 404
    )
    assert (
        await code(client.post(f"/knowledge-bases/{kb}/ask", json={"question": "hi"}, headers=bob))
        == 404
    )
    # 链接只给主人看, 读者拿不到 (不能转发出去)
    assert await code(client.get(f"/knowledge-bases/{kb}/share", headers=bob)) == 404
    # 不出现在公开列表里
    public = (await client.get("/knowledge-bases/public", headers=as_user(CAROL))).json()["data"]
    assert public["items"] == []


async def test_sharing_twice_keeps_the_same_link(client) -> None:
    kb = await make_kb(client)
    assert await share(client, kb) == await share(client, kb)
    await join(client, await share(client, kb))
    r = await client.get(f"/knowledge-bases/{kb}/share", headers=as_user(ALICE))
    assert r.json()["data"]["readers"] == 1


async def test_stopping_revokes_the_link_and_the_readers(client) -> None:
    kb = await make_kb(client)
    token = await share(client, kb)
    await join(client, token)
    r = await client.delete(f"/knowledge-bases/{kb}/share", headers=as_user(ALICE))
    assert r.json()["data"] == {"token": None, "readers": 0}
    assert await code(client.get(f"/knowledge-bases/{kb}", headers=as_user(BOB))) == 404
    assert (await join(client, token, CAROL)).status_code == 404
    # 重新分享是一个新链接
    assert await share(client, kb) != token


async def test_a_reader_can_leave(client) -> None:
    kb = await make_kb(client)
    await join(client, await share(client, kb))
    r = await client.delete(f"/knowledge-bases/{kb}/share/me", headers=as_user(BOB))
    assert r.status_code == 204
    assert await code(client.get(f"/knowledge-bases/{kb}", headers=as_user(BOB))) == 404


async def test_bad_links_and_the_owners_own_link(client) -> None:
    assert (await join(client, "nope")).status_code == 404
    kb = await make_kb(client)
    token = await share(client, kb)
    # 主人点自己的链接: 照样进得去, 不会变成自己的读者
    assert (await join(client, token, ALICE)).status_code == 200
    r = await client.get(f"/knowledge-bases/{kb}/share", headers=as_user(ALICE))
    assert r.json()["data"]["readers"] == 0
    # 删了的知识库: 链接跟着失效
    await client.delete(f"/knowledge-bases/{kb}", headers=as_user(ALICE))
    assert (await join(client, token)).status_code == 404


async def test_deleting_a_readers_account_takes_them_off_the_list(client, db) -> None:
    kb = await make_kb(client)
    await join(client, await share(client, kb))
    await db["users"].insert_one({"_id": BOB})
    assert await code(client.delete("/me", headers=as_user(BOB))) == 204
    doc = await db["knowledge_bases"].find_one({})
    assert doc["readers"] == []


async def test_turned_off_rejects_everything_but_keeps_the_data(client, db, monkeypatch) -> None:
    """关掉开关: 生成 / 查看 / 停止 / 加入都拒绝, 已加入的读者也读不到; 数据原样留着, 再打开照旧."""
    kb = await make_kb(client)
    token = await share(client, kb)
    assert (await join(client, token)).status_code == 200
    bob = as_user(BOB)

    monkeypatch.setattr(get_settings(), "share_links_enabled", False)
    for r in (
        await client.get(f"/knowledge-bases/{kb}/share", headers=as_user(ALICE)),
        await client.post(f"/knowledge-bases/{kb}/share", headers=as_user(ALICE)),
        await client.delete(f"/knowledge-bases/{kb}/share", headers=as_user(ALICE)),
        await join(client, token, CAROL),
    ):
        assert r.status_code == 404
        assert r.json()["code"] == ErrorCode.SHARE_LINKS_UNAVAILABLE
    assert await code(client.get(f"/knowledge-bases/{kb}", headers=bob)) == 404
    assert (await client.get("/knowledge-bases/shared", headers=bob)).json()["data"]["items"] == []
    doc = await db.knowledge_bases.find_one({})
    assert doc["share_token"] == token and doc["readers"] == [BOB]

    monkeypatch.setattr(get_settings(), "share_links_enabled", True)
    assert await code(client.get(f"/knowledge-bases/{kb}", headers=bob)) == 200
