"""Day1 验收测试: 一条数据能不能走完 API → Mongo → API."""

from tests.conftest import ALICE, BOB, as_user, code


async def test_health(client):
    r = await client.get("/health")
    assert r.status_code == 200
    assert r.json() == {"status": "ok"}


async def test_success_responses_share_one_envelope(client):
    """成功响应统一是 {code: 0, message: "ok", data: ...}; 列表的 data 是 {items, total}."""
    created = await client.post("/knowledge-bases", json={"name": "kb"}, headers=as_user(ALICE))
    listing = await client.get("/knowledge-bases", headers=as_user(ALICE))

    assert created.status_code == 201  # HTTP 状态码照常是真实的
    assert {k: created.json()[k] for k in ("code", "message")} == {"code": 0, "message": "ok"}
    assert created.json()["data"]["name"] == "kb"
    assert listing.json()["code"] == 0
    assert listing.json()["data"]["total"] == 1
    assert listing.json()["data"]["items"][0]["id"] == created.json()["data"]["id"]


async def test_create_returns_201_with_server_fields(client):
    r = await client.post("/knowledge-bases", json={"name": "产品文档"}, headers=as_user(ALICE))
    assert r.status_code == 201
    body = r.json()["data"]
    assert body["id"]
    assert body["owner_id"] == ALICE
    assert body["name"] == "产品文档"
    assert body["document_count"] == 0
    assert body["created_at"]


async def test_created_item_shows_up_in_list(client):
    await client.post("/knowledge-bases", json={"name": "产品文档"}, headers=as_user(ALICE))
    r = await client.get("/knowledge-bases", headers=as_user(ALICE))
    assert r.status_code == 200
    body = r.json()["data"]
    assert body["total"] == 1
    assert body["items"][0]["name"] == "产品文档"


async def test_list_is_newest_first(client):
    for name in ["第一个", "第二个", "第三个"]:
        await client.post("/knowledge-bases", json={"name": name}, headers=as_user(ALICE))
    r = await client.get("/knowledge-bases", headers=as_user(ALICE))
    assert [i["name"] for i in r.json()["data"]["items"]] == ["第三个", "第二个", "第一个"]


async def test_users_cannot_see_each_others_data(client):
    """最重要的一条. 忘了按 owner_id 过滤的话, 这条会红."""
    await client.post("/knowledge-bases", json={"name": "u1 的"}, headers=as_user(ALICE))
    await client.post("/knowledge-bases", json={"name": "u2 的"}, headers=as_user(BOB))
    r = await client.get("/knowledge-bases", headers=as_user(ALICE))
    assert r.json()["data"]["total"] == 1
    assert r.json()["data"]["items"][0]["name"] == "u1 的"


async def test_missing_user_header_is_401(client):
    r = await client.get("/knowledge-bases")
    assert r.status_code == 401


async def test_invalid_payload_is_422(client):
    """Pydantic 的校验失败由 FastAPI 自动翻译成 422, 不用你写一行代码."""
    r = await client.post("/knowledge-bases", json={"name": ""}, headers=as_user(ALICE))
    assert r.status_code == 422


async def test_id_is_a_plain_string(client):
    """ObjectId 不能泄露到 JSON 里."""
    r = await client.post("/knowledge-bases", json={"name": "t"}, headers=as_user(ALICE))
    assert isinstance(r.json()["data"]["id"], str)
    assert "$oid" not in r.text


async def test_get_one_and_isolation(client):
    kb_id = (
        await client.post("/knowledge-bases", json={"name": "kb"}, headers=as_user(ALICE))
    ).json()["data"]["id"]
    assert await code(client.get(f"/knowledge-bases/{kb_id}", headers=as_user(ALICE))) == 200
    assert await code(client.get(f"/knowledge-bases/{kb_id}", headers=as_user(BOB))) == 404
    assert await code(client.get("/knowledge-bases/bad-id", headers=as_user(ALICE))) == 404
