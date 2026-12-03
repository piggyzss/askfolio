"""MCP 服务端 (docs/ideas/agent/mcp.md): 个人访问令牌 + /mcp 上的几个只读工具.

直接发 JSON-RPC 请求 (MCP 的 Streamable HTTP 传输就是 POST 一段 JSON), 不经过 MCP 的客户端库:
测的是线上客户端真的会发的东西.
"""

from datetime import UTC, datetime, timedelta

import pytest
from app.core.config import get_settings
from app.core.errors import ErrorCode
from app.mcp import server as mcp_server
from tests.conftest import ALICE, BOB, FakeEmbedder, as_user, make_kb, run_worker, upload
from tests.test_sessions import bearer, phone_sign_in, sms  # noqa: F401 (sms 是 fixture)

CAROL = "github:3"  # 只用过网页, 没在 App 里登录过
DEMO = "github:e2e-user"  # 开发环境的 e2e 测试用户 (config.learn_demo_users)

HEADERS = {"Accept": "application/json, text/event-stream", "Content-Type": "application/json"}


@pytest.fixture(autouse=True)
async def app_users(db) -> None:
    """连接 AI 工具只给 App 用户: 这里的 Alice 和 Bob 都在 App 里登录过. Carol 没有."""
    await db["users"].insert_many(
        [{"_id": u, "app_since": datetime.now(UTC)} for u in (ALICE, BOB)]
    )


async def new_token(client, user: str = ALICE, name: str = "Claude Code") -> str:
    r = await client.post("/me/access-tokens", json={"name": name}, headers=as_user(user))
    assert r.status_code == 201
    return str(r.json()["data"]["token"])


async def rpc(client, token: str | None, method: str, params: dict | None = None):
    headers = dict(HEADERS)
    if token:
        headers["Authorization"] = f"Bearer {token}"
    body = {"jsonrpc": "2.0", "id": 1, "method": method, "params": params or {}}
    # 线上由 main.py 的 lifespan 启动会话管理器; 测试的 client 不跑 lifespan, 每次请求各起一个.
    # (不写成 fixture: pytest-asyncio 的 fixture 进入和退出不在同一个任务里, anyio 的取消范围会报错)
    async with mcp_server.running():
        return await client.post("/mcp", json=body, headers=headers)


async def call(client, token: str, tool: str, **arguments) -> tuple[str, bool]:
    r = await rpc(client, token, "tools/call", {"name": tool, "arguments": arguments})
    assert r.status_code == 200, r.text
    result = r.json()["result"]
    return result["content"][0]["text"], bool(result.get("isError"))


# ----------------------------------------------------------------------------- 令牌


async def test_tokens_are_shown_once_listed_and_revoked(client, db) -> None:
    token = await new_token(client)
    assert token.startswith("afp_")
    r = await client.get("/me/access-tokens", headers=as_user(ALICE))
    [item] = r.json()["data"]
    assert item["name"] == "Claude Code" and token.startswith(item["prefix"])
    assert "token" not in item and "hash" not in item  # 原文只在生成时返回一次
    # 库里只存哈希
    stored = await db["access_tokens"].find_one({})
    assert token not in str(stored)
    # 别人撤销不了
    await client.delete(f"/me/access-tokens/{item['id']}", headers=as_user(BOB))
    assert (await rpc(client, token, "tools/list")).status_code == 200
    r = await client.delete(f"/me/access-tokens/{item['id']}", headers=as_user(ALICE))
    assert r.status_code == 204
    assert (await rpc(client, token, "tools/list")).status_code == 401


async def test_token_limit(client, monkeypatch) -> None:
    from app.modules.auth.services import access_tokens

    monkeypatch.setattr(access_tokens, "MAX_PER_USER", 2)
    await new_token(client)
    await new_token(client)
    r = await client.post("/me/access-tokens", json={"name": "x"}, headers=as_user(ALICE))
    assert r.status_code == 429 and r.json()["code"] == ErrorCode.ACCESS_TOKEN_LIMIT


async def test_deleting_the_account_deletes_its_tokens(client, db) -> None:
    token = await new_token(client)
    assert (await client.delete("/me", headers=as_user(ALICE))).status_code == 204
    assert await db["access_tokens"].count_documents({}) == 0
    assert (await rpc(client, token, "tools/list")).status_code == 401


# ----------------------------------------------------------------------------- 只给 App 用户


async def test_only_app_users_can_list_and_create_tokens(client) -> None:
    for r in (
        await client.get("/me/access-tokens", headers=as_user(CAROL)),
        await client.post("/me/access-tokens", json={"name": "x"}, headers=as_user(CAROL)),
    ):
        assert r.status_code == 403
        assert r.json()["code"] == ErrorCode.ACCESS_TOKEN_REQUIRES_APP
    # App 用户 (Alice) 和开发环境的 e2e 用户放行
    assert (await client.get("/me/access-tokens", headers=as_user(ALICE))).status_code == 200
    await new_token(client, DEMO)
    assert len((await client.get("/me/access-tokens", headers=as_user(DEMO))).json()["data"]) == 1


async def test_requests_from_the_app_are_not_locked(client, db, sms) -> None:  # noqa: F811
    """请求本身来自 App (带访问令牌) 就放行, 和 Learn 一样: App 上线这道门之前登录的人还没打标记."""
    pair = await phone_sign_in(client)
    me = pair["user"]["id"]
    await db["users"].update_one({"_id": me}, {"$unset": {"app_since": ""}})
    assert (await client.get("/me/access-tokens", headers=as_user(me))).status_code == 403
    r = await client.get("/me/access-tokens", headers=bearer(pair["access_token"]))
    assert r.status_code == 200


async def test_mcp_refuses_tokens_whose_owner_is_not_an_app_user(client, db) -> None:
    """门加上之前生成的令牌还在: /mcp 每个请求都再查一次主人, 不交给 SDK."""
    token = await new_token(client)
    await db["users"].update_one({"_id": ALICE}, {"$unset": {"app_since": ""}})

    r = await rpc(client, token, "tools/list")
    assert r.status_code == 403
    assert r.json()["error"] == "app_required"
    assert "Askfolio iPhone app" in r.json()["message"]
    r = await rpc(client, token, "tools/call", {"name": "list_knowledge_bases", "arguments": {}})
    assert r.status_code == 403
    assert await db["access_token_usage"].count_documents({}) == 0  # 没走到工具, 不记用量

    # 不是 App 用户也能撤销
    [item] = (await db["access_tokens"].find({}).to_list(None))
    r = await client.delete(f"/me/access-tokens/{item['_id']}", headers=as_user(ALICE))
    assert r.status_code == 204
    assert (await rpc(client, token, "tools/list")).status_code == 401


async def test_mcp_works_again_after_signing_in_in_the_app(client, db) -> None:
    token = await new_token(client)
    await db["users"].update_one({"_id": ALICE}, {"$unset": {"app_since": ""}})
    assert (await rpc(client, token, "tools/list")).status_code == 403
    await db["users"].update_one({"_id": ALICE}, {"$set": {"app_since": datetime.now(UTC)}})
    assert (await rpc(client, token, "tools/list")).status_code == 200


# ----------------------------------------------------------------------------- /mcp


async def test_mcp_needs_a_token(client) -> None:
    assert (await rpc(client, None, "tools/list")).status_code == 401
    assert (await rpc(client, "afp_wrong", "tools/list")).status_code == 401
    # 网页 / App 的身份 (服务间密钥 + X-User-Id) 在这里不算数
    async with mcp_server.running():
        r = await client.post("/mcp", json={}, headers={**HEADERS, **as_user(ALICE)})
    assert r.status_code == 401


async def test_handshake_and_tool_list(client) -> None:
    token = await new_token(client)
    r = await rpc(
        client,
        token,
        "initialize",
        {
            "protocolVersion": "2025-06-18",
            "capabilities": {},
            "clientInfo": {"name": "test", "version": "0"},
        },
    )
    assert r.status_code == 200 and r.json()["result"]["serverInfo"]["name"] == "askfolio"
    tools = (await rpc(client, token, "tools/list")).json()["result"]["tools"]
    names = {t["name"] for t in tools}
    assert names == {
        "list_knowledge_bases",
        "search",
        "list_documents",
        "get_outline",
        "read_section",
        "list_topics",
        "concept_relations",
    }
    search = next(t for t in tools if t["name"] == "search")
    assert set(search["inputSchema"]["required"]) == {"kb_id", "query"}


async def test_tools_read_only_the_callers_knowledge_bases(
    client, db, use_embedder, monkeypatch
) -> None:
    monkeypatch.setattr(get_settings(), "retrieval_min_score", 0.0)
    use_embedder(FakeEmbedder())
    kb = await make_kb(client, name="Handbook")
    r = await upload(client, kb, "refunds.md", b"# Refunds\n\nRefunds take three days.")
    doc_id = r.json()["data"]["id"]
    assert await run_worker(db)
    token = await new_token(client)

    text, _ = await call(client, token, "list_knowledge_bases")
    assert kb in text and "Handbook" in text
    text, _ = await call(client, token, "list_documents", kb_id=kb)
    assert f"{doc_id}: refunds.md" in text
    text, err = await call(client, token, "search", kb_id=kb, query="refunds three days")
    assert not err and "refunds.md" in text and "Refunds take three days." in text
    text, _ = await call(client, token, "get_outline", kb_id=kb, doc_id=doc_id)
    assert f"{doc_id}:0" in text
    text, _ = await call(
        client, token, "read_section", kb_id=kb, doc_id=doc_id, section_id=f"{doc_id}:0"
    )
    assert "three days" in text

    # 工具用错: 作为工具的错误返回给客户端模型 (isError), 不是 HTTP 错误
    text, err = await call(client, token, "get_outline", kb_id=kb, doc_id="nope")
    assert err and "list_documents" in text

    # Bob 的令牌看不到 Alice 的知识库
    bobs = await new_token(client, BOB)
    text, _ = await call(client, bobs, "list_knowledge_bases")
    assert kb not in text
    text, err = await call(client, bobs, "search", kb_id=kb, query="refunds")
    assert err and "three days" not in text


# ----------------------------------------------------------------------------- 限流和用量


def at(monkeypatch, when: str) -> None:
    """把限流用的「现在」定在某个 UTC 时刻 (只影响 token_calls)."""
    from datetime import UTC, datetime

    from app.modules.auth.services import token_calls

    t = datetime.fromisoformat(when).replace(tzinfo=UTC)
    monkeypatch.setattr(token_calls, "_now", lambda: t)


def limits(monkeypatch, *, minute: int = 100, day: int = 100, user: int = 100) -> None:
    s = get_settings()
    monkeypatch.setattr(s, "mcp_calls_per_minute_per_token", minute)
    monkeypatch.setattr(s, "mcp_calls_per_day_per_token", day)
    monkeypatch.setattr(s, "mcp_calls_per_day_per_user", user)


async def token_items(client, user: str = ALICE) -> list[dict]:
    r = await client.get("/me/access-tokens", headers=as_user(user))
    return list(r.json()["data"])


async def test_per_minute_limit_refuses_with_a_readable_message(client, monkeypatch) -> None:
    limits(monkeypatch, minute=3)
    at(monkeypatch, "2026-12-01T12:00:10")
    token = await new_token(client)
    for _ in range(3):
        _, err = await call(client, token, "list_knowledge_bases")
        assert not err
    text, err = await call(client, token, "list_knowledge_bases")
    assert err
    assert text.endswith(  # SDK 在前面加了 "Error executing tool list_knowledge_bases: "
        "Rate limit reached for this access token (3 calls per minute). "
        "Retry in 50 seconds. Do not retry before then."
    )
    # 下一分钟: 重新计数
    at(monkeypatch, "2026-12-01T12:01:00")
    _, err = await call(client, token, "list_knowledge_bases")
    assert not err
    # 被拒绝的那次不算用量
    [item] = await token_items(client)
    assert item["usage_7d"] == {"total": 4, "by_tool": {"list_knowledge_bases": 4}, "stars": 0}


async def test_per_day_limit_per_token(client, monkeypatch) -> None:
    limits(monkeypatch, day=2)
    at(monkeypatch, "2026-12-01T12:00:00")
    token = await new_token(client)
    other = await new_token(client, name="Cursor")
    for _ in range(2):
        assert not (await call(client, token, "list_knowledge_bases"))[1]
    at(monkeypatch, "2026-12-01T18:30:00")
    text, err = await call(client, token, "list_knowledge_bases")
    assert err and "(2 calls per day, UTC)" in text and "Retry in about 6 hours" in text
    # 别的令牌不受影响; 第二天 (UTC) 这个令牌又能用
    assert not (await call(client, other, "list_knowledge_bases"))[1]
    at(monkeypatch, "2026-12-02T00:00:01")
    assert not (await call(client, token, "list_knowledge_bases"))[1]


async def test_per_user_limit_across_tokens_refunds_the_earlier_gates(
    client, db, monkeypatch
) -> None:
    limits(monkeypatch, user=3)
    at(monkeypatch, "2026-12-01T12:00:00")
    first = await new_token(client)
    second = await new_token(client, name="Cursor")
    bobs = await new_token(client, BOB)
    for token in (first, first, second):
        assert not (await call(client, token, "list_knowledge_bases"))[1]
    text, err = await call(client, second, "list_knowledge_bases")
    assert err and "Daily limit reached for this Askfolio account" in text
    # 被拒绝的这次: 令牌自己的分钟、天计数器都还回去了 (还是 1, 不是 2)
    second_id = next(i["id"] for i in await token_items(client) if i["name"] == "Cursor")
    for key in (f"mcp_min:{second_id}:2026-12-01T12:00", f"mcp_day:{second_id}:2026-12-01"):
        assert (await db["quota"].find_one({"_id": key}))["count"] == 1
    # 别人不受影响
    assert not (await call(client, bobs, "list_knowledge_bases"))[1]


async def test_handshake_and_tool_list_are_not_counted(client, monkeypatch) -> None:
    limits(monkeypatch, minute=1)
    token = await new_token(client)
    init = {
        "protocolVersion": "2025-06-18",
        "capabilities": {},
        "clientInfo": {"name": "test", "version": "0"},
    }
    for _ in range(3):
        assert (await rpc(client, token, "initialize", init)).status_code == 200
        assert (await rpc(client, token, "tools/list")).status_code == 200
    assert not (await call(client, token, "list_knowledge_bases"))[1]
    assert (await call(client, token, "list_knowledge_bases"))[1]
    [item] = await token_items(client)
    assert item["usage_7d"]["total"] == 1


async def test_usage_per_tool_in_the_token_list_and_revoke_deletes_it(
    client, db, monkeypatch
) -> None:
    kb = await make_kb(client)
    token = await new_token(client)
    at(monkeypatch, "2026-11-20T09:00:00")  # 11 天前: 不在最近 7 天里
    await call(client, token, "list_knowledge_bases")
    at(monkeypatch, "2026-11-25T09:00:00")  # 今天和前 6 天 = 11-25 到 12-01
    await call(client, token, "list_documents", kb_id=kb)
    at(monkeypatch, "2026-12-01T09:00:00")
    for _ in range(2):
        await call(client, token, "list_knowledge_bases")
    await call(client, token, "list_documents", kb_id=kb)
    _, err = await call(client, token, "get_outline", kb_id=kb, doc_id="nope")
    assert err  # 工具用错了也算一次调用 (查过了)
    await new_token(client, name="Unused")

    items = {i["name"]: i for i in await token_items(client)}
    usage = items["Claude Code"]["usage_7d"]
    assert usage == {
        "total": 5,
        "by_tool": {"list_documents": 2, "list_knowledge_bases": 2, "get_outline": 1},
        "stars": 0,
    }
    assert list(usage["by_tool"]) == ["list_documents", "list_knowledge_bases", "get_outline"]
    assert items["Unused"]["usage_7d"] == {"total": 0, "by_tool": {}, "stars": 0}
    stored = await db["access_token_usage"].find_one({"tool": "list_documents"})
    assert "nope" not in str(stored) and kb not in str(stored)  # 只存次数, 不存参数

    token_id = items["Claude Code"]["id"]
    r = await client.delete(f"/me/access-tokens/{token_id}", headers=as_user(ALICE))
    assert r.status_code == 204
    assert await db["access_token_usage"].count_documents({"token_id": token_id}) == 0


# ----------------------------------------------------------------------------- 星星 (mcp.md 十一)


@pytest.fixture
def stars_on(client, monkeypatch) -> None:  # 在 client 之后: client 会重建设置
    monkeypatch.setattr(get_settings(), "stars_enabled", True)


async def stars_left(client, user: str = ALICE) -> int:
    r = await client.get("/me/stars", headers=as_user(user))
    return int(r.json()["data"]["daily_left"])


async def test_with_stars_on_every_ten_calls_cost_one_star_paid_up_front(
    client, monkeypatch, stars_on
) -> None:
    today = datetime.now(UTC).date()  # 不改时间: GET /me/stars 按真实的今天算余额
    full = await stars_left(client)
    first = await new_token(client)
    second = await new_token(client, name="Cursor")
    assert not (await call(client, first, "list_knowledge_bases"))[1]
    assert await stars_left(client) == full - 1  # 第 1 次: 先扣 1 颗, 管第 1–10 次
    for _ in range(8):
        assert not (await call(client, first, "list_knowledge_bases"))[1]
    assert not (await call(client, second, "list_knowledge_bases"))[1]  # 第 10 次 (换个令牌也一起算)
    assert await stars_left(client) == full - 1
    assert not (await call(client, second, "list_knowledge_bases"))[1]  # 第 11 次: 再扣 1 颗
    assert await stars_left(client) == full - 2
    # 设置页: 星星记在扣的那一次所在的令牌上
    items = {i["name"]: i["usage_7d"] for i in await token_items(client)}
    assert (items["Claude Code"]["total"], items["Claude Code"]["stars"]) == (9, 1)
    assert (items["Cursor"]["total"], items["Cursor"]["stars"]) == (2, 1)
    # 第二天 (UTC) 从第 1 次重新数
    at(monkeypatch, f"{today + timedelta(days=1)}T00:00:01")
    assert not (await call(client, first, "list_knowledge_bases"))[1]
    items = {i["name"]: i["usage_7d"] for i in await token_items(client)}
    assert items["Claude Code"]["stars"] == 2


async def test_with_stars_on_running_out_refuses_and_gives_everything_back(
    client, db, monkeypatch, stars_on
) -> None:
    limits(monkeypatch, user=1)  # 开着星星时不用「每人每天」这道闸 (总量交给星星)
    monkeypatch.setattr(get_settings(), "mcp_calls_per_star", 2)
    at(monkeypatch, "2026-12-01T18:30:00")
    token = await new_token(client)
    daily = await stars_left(client)
    await db["quota"].insert_one({"_id": f"stars:{ALICE}:2026-12-01", "count": daily - 1})  # 只剩 1 颗
    for _ in range(2):
        assert not (await call(client, token, "list_knowledge_bases"))[1]
    text, err = await call(client, token, "list_knowledge_bases")  # 第 3 次: 要再扣 1 颗, 没了
    assert err
    assert "out of stars (Askfolio tools cost 1 star per 2 calls)" in text
    assert "refill in about 6 hours" in text and "star pack" in text
    # 被拒绝的这次: 令牌的计数器、今天第几次都还回去了, 也不算用量
    [item] = await token_items(client)
    assert (item["usage_7d"]["total"], item["usage_7d"]["stars"]) == (2, 1)
    for key in (f"mcp_min:{item['id']}:2026-12-01T18:30", f"mcp_day:{item['id']}:2026-12-01", f"mcp_calls:{ALICE}:2026-12-01"):
        assert (await db["quota"].find_one({"_id": key}))["count"] == 2
    # 买了加油包 (不过期的星星) → 马上又能用
    from app.modules.settings.services import stars

    await stars.grant(db, ALICE, "pack:test", "bought", 5, "pack", datetime.now(UTC))
    assert not (await call(client, token, "list_knowledge_bases"))[1]


async def test_with_stars_off_no_stars_are_spent(client, monkeypatch) -> None:
    monkeypatch.setattr(get_settings(), "stars_enabled", False)
    token = await new_token(client)
    assert not (await call(client, token, "list_knowledge_bases"))[1]
    [item] = await token_items(client)
    assert item["usage_7d"]["stars"] == 0
