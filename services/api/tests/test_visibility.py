"""可见性的权限矩阵: 每个接口, "主人" 和 "其他登录用户" 分别能做什么, 不能做什么.

规则 (见 repositories/knowledge_bases.py 的 get_readable / get_owned):
  读 (详情, 文档列表, 单个文档): 主人, 或知识库是 public
  写 (改设置, 删除, 上传, 重试, 删文档, 提问): 只有主人
越权一律 404, 不是 403 - 不泄露 "这个 id 存在, 你只是没权限".

这组测试守的是 "读写拆分" 最容易出错的地方: 某个写接口误用了 get_readable,
别人就能改, 删你公开的知识库. 新增任何接口, 都要在这里补上它的两行.
"""

import pytest
from tests.conftest import ALICE, BOB, FakeLLM, as_user, code, make_kb, upload

# - 创建和默认值 -


async def test_new_knowledge_base_is_private_by_default(client):
    r = await client.post("/knowledge-bases", json={"name": "kb"}, headers=as_user(ALICE))
    assert r.json()["data"]["visibility"] == "private"


async def test_invalid_visibility_is_422(client):
    r = await client.post(
        "/knowledge-bases", json={"name": "kb", "visibility": "everyone"}, headers=as_user(ALICE)
    )
    assert r.status_code == 422


# - 读: 私有的只有主人能看, 公开的所有登录用户都能看 -


@pytest.mark.parametrize(("visibility", "bob_status"), [("private", 404), ("public", 200)])
async def test_read_knowledge_base(client, visibility, bob_status):
    kb_id = await make_kb(client, visibility)
    assert await code(client.get(f"/knowledge-bases/{kb_id}", headers=as_user(ALICE))) == 200
    assert (
        await code(client.get(f"/knowledge-bases/{kb_id}", headers=as_user(BOB))) == bob_status
    )


@pytest.mark.parametrize(("visibility", "bob_status"), [("private", 404), ("public", 200)])
async def test_read_documents(client, visibility, bob_status):
    kb_id = await make_kb(client, visibility)
    doc = (await upload(client, kb_id)).json()["data"]

    r = await client.get(f"/knowledge-bases/{kb_id}/documents", headers=as_user(BOB))
    assert r.status_code == bob_status
    if bob_status == 200:
        assert [d["id"] for d in r.json()["data"]["items"]] == [doc["id"]]
    assert await code(client.get(f"/documents/{doc['id']}", headers=as_user(BOB))) == bob_status


# - 写: 别人的知识库, 哪怕是公开的, 一律 404 -


async def test_others_cannot_write_to_a_public_knowledge_base(client, use_llm):
    # 提问接口要先拿到 LLM 才进入处理函数; 测试环境没配 key 会先返回 503,
    # 换成假 LLM, 才能测到真正的权限检查
    fake = use_llm(FakeLLM(["should not be called"]))
    kb_id = await make_kb(client, "public")
    doc = (await upload(client, kb_id)).json()["data"]
    bob = as_user(BOB)

    assert (
        await code(client.patch(f"/knowledge-bases/{kb_id}", json={"name": "x"}, headers=bob))
        == 404
    )
    assert await code(client.delete(f"/knowledge-bases/{kb_id}", headers=bob)) == 404
    assert await code(upload(client, kb_id, user=BOB)) == 404
    assert await code(client.delete(f"/documents/{doc['id']}", headers=bob)) == 404
    assert await code(client.post(f"/documents/{doc['id']}/retry", headers=bob)) == 404
    # 提问会消耗主人的 LLM 费用: 访客不能问, 而且在调用 LLM 之前就被拦下
    r = await client.post(f"/knowledge-bases/{kb_id}/ask", json={"question": "hi"}, headers=bob)
    assert r.status_code == 404
    assert fake.calls == []

    # 什么都没被改动
    after = (await client.get(f"/knowledge-bases/{kb_id}", headers=as_user(ALICE))).json()["data"]
    assert after["name"] == "kb" and after["document_count"] == 1


# - 改设置 -


async def test_owner_can_change_visibility(client):
    kb_id = await make_kb(client, "private")
    r = await client.patch(
        f"/knowledge-bases/{kb_id}", json={"visibility": "public"}, headers=as_user(ALICE)
    )
    assert r.status_code == 200
    assert r.json()["data"]["visibility"] == "public"
    assert r.json()["data"]["name"] == "kb"  # 没传的字段保持原样
    assert await code(client.get(f"/knowledge-bases/{kb_id}", headers=as_user(BOB))) == 200

    # 再改回私有: 别人立刻就看不到了
    await client.patch(
        f"/knowledge-bases/{kb_id}", json={"visibility": "private"}, headers=as_user(ALICE)
    )
    assert await code(client.get(f"/knowledge-bases/{kb_id}", headers=as_user(BOB))) == 404


async def test_patch_validates_fields(client):
    kb_id = await make_kb(client)
    r = await client.patch(
        f"/knowledge-bases/{kb_id}", json={"name": ""}, headers=as_user(ALICE)
    )
    assert r.status_code == 422


# - 公开列表 -


async def test_public_list_shows_others_public_only(client):
    await make_kb(client, "public", user=ALICE, name="alice public")
    await make_kb(client, "private", user=ALICE, name="alice private")
    await make_kb(client, "public", user=BOB, name="bob public")

    r = await client.get("/knowledge-bases/public", headers=as_user(BOB))
    assert r.status_code == 200
    # 只有别人公开的; 自己的 (bob public) 不在这里, 别人私有的更不在
    assert [kb["name"] for kb in r.json()["data"]["items"]] == ["alice public"]


async def test_public_list_requires_login(client):
    assert await code(client.get("/knowledge-bases/public")) == 401


async def test_own_list_still_only_shows_own(client):
    """公开不改变 "你的知识库": 别人公开的不会混进你自己的列表."""
    await make_kb(client, "public", user=ALICE)
    r = await client.get("/knowledge-bases", headers=as_user(BOB))
    assert r.json()["data"]["total"] == 0
