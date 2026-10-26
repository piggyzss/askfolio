"""Day2 验收测试：上传 → 入队 → worker 处理 → 状态可见。"""

from datetime import timedelta

from app.config import get_settings
from app.services import worker
from tests.conftest import as_user

LEASE = timedelta(seconds=60)


async def make_kb(client, user="u1") -> str:
    r = await client.post("/knowledge-bases", json={"name": "kb"}, headers=as_user(user))
    return r.json()["id"]


async def upload(client, kb_id, name="a.md", data=b"# hello", user="u1"):
    return await client.post(
        f"/knowledge-bases/{kb_id}/documents",
        files={"file": (name, data, "application/octet-stream")},
        headers=as_user(user),
    )


async def test_upload_returns_pending_document(client):
    kb_id = await make_kb(client)
    r = await upload(client, kb_id)
    assert r.status_code == 201
    body = r.json()
    assert body["status"] == "pending"
    assert body["kb_id"] == kb_id
    assert body["content_type"] == "text/markdown"  # 按扩展名定，不信客户端的 Content-Type
    assert body["size_bytes"] == len(b"# hello")


async def test_upload_increments_kb_document_count(client):
    kb_id = await make_kb(client)
    await upload(client, kb_id, "a.md", b"a")
    await upload(client, kb_id, "b.md", b"b")
    r = await client.get("/knowledge-bases", headers=as_user("u1"))
    assert r.json()["items"][0]["document_count"] == 2


async def test_duplicate_upload_is_idempotent(client, db):
    """同一内容传两次：第二次 200、同一个 id，计数和任务都不重复。"""
    kb_id = await make_kb(client)
    first = await upload(client, kb_id, "a.md", b"same")
    second = await upload(client, kb_id, "renamed.md", b"same")
    assert first.status_code == 201
    assert second.status_code == 200
    assert second.json()["id"] == first.json()["id"]
    assert await db["documents"].count_documents({}) == 1
    assert await db["document_blobs"].count_documents({}) == 1
    assert await db["jobs"].count_documents({}) == 1
    r = await client.get("/knowledge-bases", headers=as_user("u1"))
    assert r.json()["items"][0]["document_count"] == 1


async def test_same_file_in_different_kbs_is_allowed(client):
    kb1, kb2 = await make_kb(client), await make_kb(client)
    assert (await upload(client, kb1, data=b"x")).status_code == 201
    assert (await upload(client, kb2, data=b"x")).status_code == 201


async def test_unsupported_type_is_415(client):
    kb_id = await make_kb(client)
    r = await upload(client, kb_id, "evil.exe", b"MZ")
    assert r.status_code == 415


async def test_too_large_is_413(client, monkeypatch):
    monkeypatch.setattr(get_settings(), "max_upload_bytes", 10)
    kb_id = await make_kb(client)
    r = await upload(client, kb_id, "big.txt", b"x" * 11)
    assert r.status_code == 413


async def test_list_documents_newest_first(client):
    kb_id = await make_kb(client)
    for i in range(3):
        await upload(client, kb_id, f"{i}.md", str(i).encode())
    r = await client.get(f"/knowledge-bases/{kb_id}/documents", headers=as_user("u1"))
    assert r.status_code == 200
    assert [d["filename"] for d in r.json()["items"]] == ["2.md", "1.md", "0.md"]


async def test_cannot_touch_other_users_kb_or_document(client):
    """越权统一 404，不是 403 —— 不承认这个 id 存在。"""
    kb_id = await make_kb(client, "u1")
    doc_id = (await upload(client, kb_id)).json()["id"]

    assert (await upload(client, kb_id, user="u2")).status_code == 404
    r = await client.get(f"/knowledge-bases/{kb_id}/documents", headers=as_user("u2"))
    assert r.status_code == 404
    assert (await client.get(f"/documents/{doc_id}", headers=as_user("u2"))).status_code == 404


async def test_malformed_id_is_404_not_500(client):
    r = await client.get("/documents/not-an-object-id", headers=as_user("u1"))
    assert r.status_code == 404


async def test_worker_makes_document_ready(client, db):
    """完整的链路 A 前半段：上传 → worker 领任务 → 文档 ready。"""
    kb_id = await make_kb(client)
    doc_id = (await upload(client, kb_id, "zh.md", "你好，世界".encode())).json()["id"]

    assert await worker.run_once(db, worker_id="w1", lease=LEASE) is True
    assert await worker.run_once(db, worker_id="w1", lease=LEASE) is False  # 队列空了

    body = (await client.get(f"/documents/{doc_id}", headers=as_user("u1"))).json()
    assert body["status"] == "ready"
    assert body["char_count"] == 5  # 字符数，不是字节数（UTF-8 下是 15 字节）
    assert (await db["jobs"].find_one({"doc_id": doc_id}))["status"] == "succeeded"


async def test_bad_encoding_fails_without_retry_then_manual_retry(client, db):
    kb_id = await make_kb(client)
    doc_id = (await upload(client, kb_id, "gbk.txt", "中文".encode("gbk"))).json()["id"]

    await worker.run_once(db, worker_id="w1", lease=LEASE)
    body = (await client.get(f"/documents/{doc_id}", headers=as_user("u1"))).json()
    assert body["status"] == "failed"
    assert "UTF-8" in body["error"]
    job = await db["jobs"].find_one({"doc_id": doc_id})
    assert job["attempts"] == 1  # 永久错误不浪费重试次数

    r = await client.post(f"/documents/{doc_id}/retry", headers=as_user("u1"))
    assert r.status_code == 202
    assert r.json()["status"] == "pending"
    assert r.json()["error"] is None
    assert (await db["jobs"].find_one({"doc_id": doc_id}))["status"] == "queued"


async def test_retry_non_failed_document_is_409(client):
    kb_id = await make_kb(client)
    doc_id = (await upload(client, kb_id)).json()["id"]
    r = await client.post(f"/documents/{doc_id}/retry", headers=as_user("u1"))
    assert r.status_code == 409
