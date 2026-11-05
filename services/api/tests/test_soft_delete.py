"""软删除：删除后在每个接口里都查不到；数据其实还在（保留期内可恢复），到期由 TTL 清理。

软删除最大的风险是某个读查询忘了排除已删除的数据，让它「复活」。
所以这里对每个读接口都检查一遍。新增读接口时，在这里补一条。
"""

from datetime import timedelta

from app.repositories import documents as doc_repo
from app.services import worker
from bson import ObjectId
from tests.conftest import ALICE, BOB, as_user, code, make_kb, upload

LEASE = timedelta(seconds=60)


# —— 删除文档 ——


async def test_deleted_document_disappears_everywhere(client):
    kb_id = await make_kb(client, "public")
    doc_id = (await upload(client, kb_id)).json()["id"]

    r = await client.delete(f"/documents/{doc_id}", headers=as_user(ALICE))
    assert r.status_code == 204

    for user in (ALICE, BOB):  # 主人和公开知识库的访客都看不到了
        listing = await client.get(f"/knowledge-bases/{kb_id}/documents", headers=as_user(user))
        assert listing.json()["total"] == 0
        assert await code(client.get(f"/documents/{doc_id}", headers=as_user(user))) == 404
    assert await code(client.post(f"/documents/{doc_id}/retry", headers=as_user(ALICE))) == 404
    # 再删一次：已经不存在了
    assert await code(client.delete(f"/documents/{doc_id}", headers=as_user(ALICE))) == 404


async def test_deleting_a_document_decrements_the_count(client):
    kb_id = await make_kb(client)
    doc_id = (await upload(client, kb_id)).json()["id"]
    await upload(client, kb_id, name="b.md", data=b"# other")
    await client.delete(f"/documents/{doc_id}", headers=as_user(ALICE))
    kb = (await client.get(f"/knowledge-bases/{kb_id}", headers=as_user(ALICE))).json()
    assert kb["document_count"] == 1


async def test_same_file_can_be_uploaded_again_after_delete(client):
    """去重的唯一索引只约束没被删除的记录（部分索引）。

    如果还是全量唯一索引，这里会被当成重复文件、返回 200。
    """
    kb_id = await make_kb(client)
    first = (await upload(client, kb_id)).json()
    await client.delete(f"/documents/{first['id']}", headers=as_user(ALICE))

    r = await upload(client, kb_id)
    assert r.status_code == 201
    assert r.json()["id"] != first["id"]


async def test_data_is_kept_until_ttl_expires(client, db):
    """软删除：记录还在，只是打了标记。保留期内需要时可以用脚本恢复。"""
    kb_id = await make_kb(client)
    doc_id = (await upload(client, kb_id)).json()["id"]
    await client.delete(f"/documents/{doc_id}", headers=as_user(ALICE))

    raw = await db["documents"].find_one({"_id": ObjectId(doc_id)})
    blob = await db["document_blobs"].find_one({"_id": ObjectId(doc_id)})
    job = await db["jobs"].find_one({"doc_id": doc_id})
    for record in (raw, blob, job):
        assert record is not None
        assert record["deleted"] is True
        assert record["deleted_at"] is not None


async def test_worker_skips_jobs_of_deleted_documents(client, db):
    kb_id = await make_kb(client)
    doc_id = (await upload(client, kb_id)).json()["id"]
    await client.delete(f"/documents/{doc_id}", headers=as_user(ALICE))

    assert await worker.run_once(db, worker_id="w1", lease=LEASE) is False


# —— 删除知识库（级联）——


async def test_deleted_knowledge_base_disappears_everywhere(client, db):
    kb_id = await make_kb(client, "public")
    doc_id = (await upload(client, kb_id)).json()["id"]

    r = await client.delete(f"/knowledge-bases/{kb_id}", headers=as_user(ALICE))
    assert r.status_code == 204

    assert (await client.get("/knowledge-bases", headers=as_user(ALICE))).json()["total"] == 0
    assert (await client.get("/knowledge-bases/public", headers=as_user(BOB))).json()["total"] == 0
    for user in (ALICE, BOB):
        h = as_user(user)
        assert await code(client.get(f"/knowledge-bases/{kb_id}", headers=h)) == 404
        assert await code(client.get(f"/knowledge-bases/{kb_id}/documents", headers=h)) == 404
        assert await code(client.get(f"/documents/{doc_id}", headers=h)) == 404
    # 已删除的知识库：不能再上传、改设置、再删一次
    assert await code(upload(client, kb_id)) == 404
    assert (
        await code(
            client.patch(f"/knowledge-bases/{kb_id}", json={"name": "x"}, headers=as_user(ALICE))
        )
        == 404
    )
    assert await code(client.delete(f"/knowledge-bases/{kb_id}", headers=as_user(ALICE))) == 404

    # 级联：文档、原始文件、任务都被打上了删除标记；worker 不会再领它的任务
    for coll, query in [
        ("documents", {"_id": ObjectId(doc_id)}),
        ("document_blobs", {"_id": ObjectId(doc_id)}),
        ("jobs", {"doc_id": doc_id}),
    ]:
        assert (await db[coll].find_one(query))["deleted"] is True, coll
    assert await worker.run_once(db, worker_id="w1", lease=LEASE) is False


async def test_interrupted_cascade_can_be_finished_by_deleting_again(client, db):
    """级联删除崩在中途（文档删了、原始文件还没删），再点一次删除能把剩下的清干净。"""
    kb_id = await make_kb(client)
    doc_id = (await upload(client, kb_id)).json()["id"]
    # 模拟：只完成了第一步（文档被标记删除），后面的步骤没来得及执行
    await doc_repo.soft_delete_by_kb(db, kb_id)

    assert await code(client.delete(f"/knowledge-bases/{kb_id}", headers=as_user(ALICE))) == 204
    blob = await db["document_blobs"].find_one({"_id": ObjectId(doc_id)})
    assert blob["deleted"] is True  # 重试时把上次漏掉的原始文件也标记了


async def test_ttl_indexes_exist(client, db):
    """真正的清理交给 MongoDB：四个集合都要有 deleted_at 上的 TTL 索引。"""
    for coll in ("knowledge_bases", "documents", "document_blobs", "jobs"):
        info = await db[coll].index_information()
        assert info["deleted_at_ttl"]["expireAfterSeconds"] == 30 * 24 * 3600, coll
