"""Day2 验收测试: 上传 → 入队 → worker 处理 → 状态可见."""


from app.core.config import get_settings
from tests.conftest import ALICE, BOB, as_user, make_kb, run_worker, upload


async def test_upload_returns_pending_document(client):
    kb_id = await make_kb(client)
    r = await upload(client, kb_id)
    assert r.status_code == 201
    body = r.json()["data"]
    assert body["status"] == "pending"
    assert body["kb_id"] == kb_id
    assert body["content_type"] == "text/markdown"  # 按扩展名定, 不信客户端的 Content-Type
    assert body["size_bytes"] == len(b"# hello")


async def test_percent_encoded_filename_is_decoded(client):
    # iOS 选的中文文件名有时被编码后才传上来: 存成能看懂的名字
    kb_id = await make_kb(client)
    r = await upload(client, kb_id, name="%E5%AE%8C%E6%95%B4%E6%8C%87%E5%8D%97.md")
    assert r.status_code == 201
    assert r.json()["data"]["filename"] == "完整指南.md"


def test_readable_filename_keeps_names_that_only_look_encoded():
    from app.modules.documents.services.documents import readable_filename

    assert readable_filename("100%.md") == "100%.md"
    assert readable_filename("bad%FF%FE.md") == "bad%FF%FE.md"  # 解不成 UTF-8: 原样
    assert readable_filename("notes.md") == "notes.md"


async def test_upload_increments_kb_document_count(client):
    kb_id = await make_kb(client)
    await upload(client, kb_id, "a.md", b"a")
    await upload(client, kb_id, "b.md", b"b")
    r = await client.get("/knowledge-bases", headers=as_user(ALICE))
    assert r.json()["data"]["items"][0]["document_count"] == 2


async def test_duplicate_upload_is_idempotent(client, db):
    """同一内容传两次: 第二次 200, 同一个 id, 计数和任务都不重复."""
    kb_id = await make_kb(client)
    first = await upload(client, kb_id, "a.md", b"same")
    second = await upload(client, kb_id, "renamed.md", b"same")
    assert first.status_code == 201
    assert second.status_code == 200
    assert second.json()["data"]["id"] == first.json()["data"]["id"]
    assert await db["documents"].count_documents({}) == 1
    assert await db["document_blobs"].count_documents({}) == 1
    assert await db["jobs"].count_documents({}) == 1
    r = await client.get("/knowledge-bases", headers=as_user(ALICE))
    assert r.json()["data"]["items"][0]["document_count"] == 1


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
    r = await client.get(f"/knowledge-bases/{kb_id}/documents", headers=as_user(ALICE))
    assert r.status_code == 200
    assert [d["filename"] for d in r.json()["data"]["items"]] == ["2.md", "1.md", "0.md"]


async def test_cannot_touch_other_users_kb_or_document(client):
    """越权统一 404, 不是 403 - 不承认这个 id 存在."""
    kb_id = await make_kb(client)
    doc_id = (await upload(client, kb_id)).json()["data"]["id"]

    assert (await upload(client, kb_id, user=BOB)).status_code == 404
    r = await client.get(f"/knowledge-bases/{kb_id}/documents", headers=as_user(BOB))
    assert r.status_code == 404
    assert (await client.get(f"/documents/{doc_id}", headers=as_user(BOB))).status_code == 404


async def test_malformed_id_is_404_not_500(client):
    r = await client.get("/documents/not-an-object-id", headers=as_user(ALICE))
    assert r.status_code == 404


async def test_worker_makes_document_ready(client, db):
    """完整的链路 A 前半段: 上传 → worker 领任务 → 文档 ready."""
    kb_id = await make_kb(client)
    doc_id = (await upload(client, kb_id, "zh.md", "你好，世界".encode())).json()["data"]["id"]

    assert await run_worker(db) is True
    assert await run_worker(db) is False  # 队列空了

    body = (await client.get(f"/documents/{doc_id}", headers=as_user(ALICE))).json()["data"]
    assert body["status"] == "ready"
    # 字符数, 不是字节数 (UTF-8 下是 15 字节); 这么短的文档只有一个父块, 一个子块
    assert body["stats"] == {"chars": 5, "parents": 1, "chunks": 1}
    assert (await db["jobs"].find_one({"doc_id": doc_id}))["status"] == "succeeded"


async def test_bad_encoding_fails_without_retry_then_manual_retry(client, db):
    kb_id = await make_kb(client)
    doc_id = (await upload(client, kb_id, "gbk.txt", "中文".encode("gbk"))).json()["data"]["id"]

    await run_worker(db)
    body = (await client.get(f"/documents/{doc_id}", headers=as_user(ALICE))).json()["data"]
    assert body["status"] == "failed"
    assert "UTF-8" in body["error"]
    job = await db["jobs"].find_one({"doc_id": doc_id})
    assert job["attempts"] == 1  # 永久错误不浪费重试次数

    r = await client.post(f"/documents/{doc_id}/retry", headers=as_user(ALICE))
    assert r.status_code == 202
    assert r.json()["data"]["status"] == "pending"
    assert r.json()["data"]["error"] is None  # 文档上次的失败原因被清空
    assert (await db["jobs"].find_one({"doc_id": doc_id}))["status"] == "queued"


async def test_retry_is_not_overwritten_when_worker_finishes_first(client, db, monkeypatch):
    """重试时 worker 抢先处理完: 文档应该是 ready, 不能被改回 pending."""
    from app.modules.documents.jobs import repository as job_repo

    kb_id = await make_kb(client)
    doc_id = (await upload(client, kb_id, "gbk.txt", "中文".encode("gbk"))).json()["data"]["id"]
    await run_worker(db)
    # 换成能解析的内容, 这次重试会成功
    await db["document_blobs"].update_one({}, {"$set": {"data": "中文".encode()}})

    # 模拟最坏的时机: 任务一回到队列, worker 立刻把它处理完
    requeue = job_repo.requeue_failed

    async def requeue_then_run(db_, kind, doc_id_):
        requeued = await requeue(db_, kind, doc_id_)
        await run_worker(db_)
        return requeued

    monkeypatch.setattr(job_repo, "requeue_failed", requeue_then_run)
    r = await client.post(f"/documents/{doc_id}/retry", headers=as_user(ALICE))
    assert r.status_code == 202
    assert r.json()["data"]["status"] == "ready"


async def test_retry_non_failed_document_is_409(client):
    kb_id = await make_kb(client)
    doc_id = (await upload(client, kb_id)).json()["data"]["id"]
    r = await client.post(f"/documents/{doc_id}/retry", headers=as_user(ALICE))
    assert r.status_code == 409


# - 查看文档内容 -


async def test_owner_can_view_document_content(client):
    kb_id = await make_kb(client)
    doc_id = (await upload(client, kb_id, data="# 你好\nhello".encode())).json()["data"]["id"]
    r = await client.get(f"/documents/{doc_id}/content", headers=as_user(ALICE))
    assert r.status_code == 200
    body = r.json()["data"]
    assert body["text"] == "# 你好\nhello"
    assert body["filename"] == "a.md"
    assert body["total_chars"] == len("# 你好\nhello")
    assert body["truncated"] is False


async def test_content_follows_read_permission(client):
    """和文档列表同一条规则: 别人的私有知识库 404; 公开的可以看."""
    kb_id = await make_kb(client)
    doc_id = (await upload(client, kb_id)).json()["data"]["id"]
    url = f"/documents/{doc_id}/content"
    assert (await client.get(url, headers=as_user(BOB))).status_code == 404

    await client.patch(
        f"/knowledge-bases/{kb_id}", json={"visibility": "public"}, headers=as_user(ALICE)
    )
    assert (await client.get(url, headers=as_user(BOB))).status_code == 200


async def test_deleted_document_content_is_404(client):
    kb_id = await make_kb(client)
    doc_id = (await upload(client, kb_id)).json()["data"]["id"]
    await client.delete(f"/documents/{doc_id}", headers=as_user(ALICE))
    r = await client.get(f"/documents/{doc_id}/content", headers=as_user(ALICE))
    assert r.status_code == 404


async def test_non_utf8_content_is_422_with_code(client):
    kb_id = await make_kb(client)
    doc_id = (await upload(client, kb_id, name="b.txt", data=b"\xff\xfe\x00bad")).json()["data"]["id"]
    r = await client.get(f"/documents/{doc_id}/content", headers=as_user(ALICE))
    assert r.status_code == 422
    assert r.json()["code"] == 4220201


async def test_very_long_content_is_truncated(client, monkeypatch):
    from app.modules.documents.services import documents as service

    monkeypatch.setattr(service, "MAX_VIEW_CHARS", 10)
    kb_id = await make_kb(client)
    doc_id = (await upload(client, kb_id, data=b"0123456789abcdef")).json()["data"]["id"]
    body = (await client.get(f"/documents/{doc_id}/content", headers=as_user(ALICE))).json()["data"]
    assert body["text"] == "0123456789"
    assert body["total_chars"] == 16
    assert body["truncated"] is True


async def test_too_much_plain_text_is_refused_at_upload(client, monkeypatch):
    """纯文本 (md / txt) 上传时就能数出字数: 超了当场 413 DOCUMENT_TOO_LONG, 不用等入库处理到一半 (quota-notice.md 第 2 条)."""
    from app.core.config import get_settings
    from app.core.errors import ErrorCode

    monkeypatch.setattr(get_settings(), "max_document_chars", 50)
    kb_id = await make_kb(client)
    r = await upload(client, kb_id, "long.md", b"# Long\n\n" + b"word " * 40)
    assert r.status_code == 413
    assert r.json()["code"] == ErrorCode.DOCUMENT_TOO_LONG
    assert r.json()["details"]["quota"] == {"kind": "document_chars", "limit": 50, "used": 208, "resets_at": None}


async def test_too_much_text_fails_with_a_clear_reason(client, db, monkeypatch):
    """文字量上限 (docs/ideas/engineering/upload-storage.md 第四节): 要解析才知道字数的 (PDF / Word), 在入库任务里永久失败,
    文档上记着错误码和 quota, 前端显示本地化的原因. 这里用「上传时上限还够、处理时调小了」模拟同一条路."""
    from app.core.config import get_settings
    from app.core.errors import ErrorCode

    kb_id = await make_kb(client)
    doc_id = (await upload(client, kb_id, "long.md", b"# Long\n\n" + b"word " * 40)).json()["data"]["id"]
    monkeypatch.setattr(get_settings(), "max_document_chars", 50)
    await run_worker(db)
    body = (await client.get(f"/documents/{doc_id}", headers=as_user(ALICE))).json()["data"]
    assert body["status"] == "failed"
    assert "Too much text" in body["error"] and "Split the file" in body["error"]
    assert body["error_code"] == ErrorCode.DOCUMENT_TOO_LONG
    assert body["error_details"]["quota"]["kind"] == "document_chars"
    assert (await db["jobs"].find_one({"doc_id": doc_id}))["attempts"] == 1  # 不重试
    # 规范文本和块都没有写进去
    assert await db["document_texts"].count_documents({}) == 0
