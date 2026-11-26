"""MCP 服务端 (docs/ideas/agent/mcp.md): 个人访问令牌 + /mcp 上的几个只读工具.

直接发 JSON-RPC 请求 (MCP 的 Streamable HTTP 传输就是 POST 一段 JSON), 不经过 MCP 的客户端库:
测的是线上客户端真的会发的东西.
"""

from app.core.config import get_settings
from app.core.errors import ErrorCode
from app.mcp import server as mcp_server
from tests.conftest import ALICE, BOB, FakeEmbedder, as_user, make_kb, run_worker, upload

HEADERS = {"Accept": "application/json, text/event-stream", "Content-Type": "application/json"}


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
    await db["users"].insert_one({"_id": ALICE})
    assert (await client.delete("/me", headers=as_user(ALICE))).status_code == 204
    assert await db["access_tokens"].count_documents({}) == 0
    assert (await rpc(client, token, "tools/list")).status_code == 401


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
