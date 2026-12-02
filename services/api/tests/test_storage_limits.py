"""每人能存多少 (2026-11-30): 文档份数 / 页数上限, 向量的二进制存法, 最近一次用的日期.

上限按子块数算 (每个子块一个向量, 是数据库成本的来源), 对用户换算成页 (services/storage.py).
"""

from datetime import UTC, datetime, timedelta

from app.core.config import get_settings
from app.core.errors import ErrorCode
from app.modules.auth import api as auth_api
from app.modules.documents.index.repositories import chunks
from app.modules.documents.services.storage import CHUNKS_PER_PAGE
from bson import ObjectId
from bson.binary import Binary
from tests.conftest import ALICE, BOB, FakeEmbedder, as_user, make_kb, run_worker, upload

# ---------- 上限 ----------


async def test_document_limit_blocks_new_uploads_only(client, monkeypatch):
    monkeypatch.setattr(get_settings(), "max_documents_per_user", 2)
    kb_a = await make_kb(client, name="a")
    kb_b = await make_kb(client, name="b")
    assert (await upload(client, kb_a, "1.md", b"# one")).status_code == 201
    assert (await upload(client, kb_b, "2.md", b"# two")).status_code == 201  # 所有知识库加起来算

    r = await upload(client, kb_a, "3.md", b"# three")
    assert r.status_code == 403
    body = r.json()
    assert body["code"] == ErrorCode.STORAGE_LIMIT_REACHED
    assert body["details"] == {
        "kind": "documents",
        "used": 2,
        "limit": 2,
        # 统一的额度提示 (docs/ideas/platform/quota-notice.md): 前端按 quota 读
        "quota": {"kind": "stored_documents", "limit": 2, "used": 2, "resets_at": None},
    }

    # 已有的文件再传一次不占新额度, 照常返回那一份
    assert (await upload(client, kb_a, "1.md", b"# one")).status_code == 200
    # 别人不受影响
    kb_bob = await make_kb(client, user=BOB)
    assert (await upload(client, kb_bob, "x.md", b"# bob", user=BOB)).status_code == 201


async def test_deleting_a_document_frees_room(client, monkeypatch):
    monkeypatch.setattr(get_settings(), "max_documents_per_user", 1)
    kb_id = await make_kb(client)
    doc_id = (await upload(client, kb_id, "1.md", b"# one")).json()["data"]["id"]
    assert (await upload(client, kb_id, "2.md", b"# two")).status_code == 403

    r = await client.delete(f"/documents/{doc_id}", headers=as_user(ALICE))
    assert r.status_code == 204
    assert (await upload(client, kb_id, "2.md", b"# two")).status_code == 201


async def test_page_limit_counts_chunks_of_processed_documents(client, db, monkeypatch):
    monkeypatch.setattr(get_settings(), "max_chunks_per_user", 4)
    kb_id = await make_kb(client)
    doc_id = (await upload(client, kb_id, "1.md", b"# one")).json()["data"]["id"]
    assert await run_worker(db)
    # 处理完写了 stats.chunks; 假装这份文档切出了 4 个子块 (= 上限)
    await db.documents.update_one({"_id": ObjectId(doc_id)}, {"$set": {"stats.chunks": 4}})

    r = await upload(client, kb_id, "2.md", b"# two")
    assert r.status_code == 403
    assert r.json()["details"] == {
        "kind": "pages",
        "used": 4 // CHUNKS_PER_PAGE,
        "limit": 4 // CHUNKS_PER_PAGE,
        "quota": {"kind": "stored_pages", "limit": 4 // CHUNKS_PER_PAGE, "used": 4 // CHUNKS_PER_PAGE, "resets_at": None},
    }


async def test_zero_means_no_limit(client, monkeypatch):
    monkeypatch.setattr(get_settings(), "max_documents_per_user", 0)
    monkeypatch.setattr(get_settings(), "max_chunks_per_user", 0)
    kb_id = await make_kb(client)
    for i in range(3):
        assert (await upload(client, kb_id, f"{i}.md", f"# doc {i}".encode())).status_code == 201


# ---------- 向量的存法 ----------


async def test_vectors_are_stored_as_binary_and_still_searchable(client, db, use_embedder):
    fake = use_embedder(FakeEmbedder())
    kb_id = await make_kb(client)
    await upload(client, kb_id, "bio.md", b"# Photosynthesis\n\nPlants turn light into sugar.")
    assert await run_worker(db)

    child = await db.child_chunks.find_one({"kb_id": kb_id})
    assert isinstance(child["embedding"], Binary)
    assert len(chunks.unpack(child["embedding"])) == 64

    hits = await chunks.search_local(
        db, ALICE, kb_id, fake.vector("photosynthesis light sugar"), limit=3
    )
    assert hits and hits[0].score > 0.5


async def test_old_array_vectors_are_read_and_packed(client, db, use_embedder):
    fake = use_embedder(FakeEmbedder())
    kb_id = await make_kb(client)
    await upload(client, kb_id, "bio.md", b"# Photosynthesis\n\nPlants turn light into sugar.")
    assert await run_worker(db)
    child = await db.child_chunks.find_one({"kb_id": kb_id})
    # 改回以前的存法 (数字数组): 读的地方要两种都认
    as_list = list(chunks.unpack(child["embedding"]))
    await db.child_chunks.update_one({"_id": child["_id"]}, {"$set": {"embedding": as_list}})
    query = fake.vector("photosynthesis light sugar")
    before = await chunks.search_local(db, ALICE, kb_id, query, limit=3)

    assert await chunks.count_unpacked(db) == 1
    assert await chunks.pack_embeddings(db) == 1
    assert await chunks.count_unpacked(db) == 0
    assert await chunks.pack_embeddings(db) == 0  # 重复跑没事
    after = await chunks.search_local(db, ALICE, kb_id, query, limit=3)
    assert [h.seq for h in after] == [h.seq for h in before]
    assert abs(after[0].score - before[0].score) < 1e-6


def test_index_definition_compare_ignores_extra_defaults():
    ours = chunks._vector_index_definition(768, "scalar")
    # Atlas 返回的定义可能多带默认值, 字段顺序也可能不同: 不该当成 "变了"
    theirs = {
        "fields": [
            {"type": "filter", "path": "owner_id"},
            {"type": "filter", "path": "kb_id"},
            {
                "type": "vector",
                "path": "embedding",
                "numDimensions": 768,
                "similarity": "dotProduct",
                "quantization": "scalar",
                "hnswOptions": {"maxEdges": 16},
            },
        ]
    }
    assert chunks._index_key(ours) == chunks._index_key(theirs)
    # 压缩开关变了才算变
    assert chunks._index_key(chunks._vector_index_definition(768, "none")) != chunks._index_key(theirs)
    assert "quantization" not in chunks._vector_index_definition(768, "none")["fields"][0]


# ---------- 最近一次用的日期 ----------


async def test_requests_record_last_active_once_a_day(client, db):
    await db.users.insert_one({"_id": ALICE, "name": "Alice"})
    auth_api._SEEN.clear()
    await client.get("/knowledge-bases", headers=as_user(ALICE))
    first = (await db.users.find_one({"_id": ALICE}))["last_active_at"]
    assert first is not None

    # 同一天再来: 不再写库 (这个进程记着), 库里也不会改
    await client.get("/knowledge-bases", headers=as_user(ALICE))
    assert (await db.users.find_one({"_id": ALICE}))["last_active_at"] == first

    # 昨天记的: 今天第一次用会更新
    yesterday = datetime.now(UTC) - timedelta(days=1)
    await db.users.update_one({"_id": ALICE}, {"$set": {"last_active_at": yesterday}})
    auth_api._SEEN.clear()
    await client.get("/knowledge-bases", headers=as_user(ALICE))
    assert (await db.users.find_one({"_id": ALICE}))["last_active_at"].date() == datetime.now(UTC).date()


# ---------- Atlas 向量索引: 建还是改 (用假的集合, 不连 Atlas) ----------


class FakeSearchIndexes:
    """模拟 Atlas 搜索索引的几个调用; fail_create / fail_update 设成异常就让那一步失败."""

    def __init__(self, existing=None, fail_create=None, fail_update=None):
        self.existing = existing  # 现有索引的 latestDefinition, None = 没有
        self.fail_create = fail_create
        self.fail_update = fail_update
        self.created: list[dict] = []
        self.updated: list[dict] = []

    async def list_search_indexes(self, name):
        rows = [{"name": name, "latestDefinition": self.existing}] if self.existing else []

        async def gen():
            for r in rows:
                yield r

        return gen()

    async def create_search_index(self, model):
        if self.fail_create and "quantization" in str(model["definition"]):
            raise self.fail_create
        self.created.append(model["definition"])

    async def update_search_index(self, name, definition):
        if self.fail_update:
            raise self.fail_update
        self.updated.append(definition)

    async def create_index(self, *args, **kwargs):
        return None


def _db(coll):
    return {chunks.PARENTS: coll, chunks.CHILDREN: coll}


async def test_vector_index_same_definition_is_left_alone():
    scalar = chunks._vector_index_definition(768, "scalar")
    coll = FakeSearchIndexes(existing=scalar)
    await chunks._ensure_vector_index(_db(coll), scalar)
    assert coll.created == [] and coll.updated == []


async def test_vector_index_is_updated_when_quantization_changes():
    coll = FakeSearchIndexes(existing=chunks._vector_index_definition(768, "none"))
    scalar = chunks._vector_index_definition(768, "scalar")
    await chunks._ensure_vector_index(_db(coll), scalar)
    assert coll.updated == [scalar] and coll.created == []


async def test_missing_vector_index_falls_back_to_plain_when_quantization_is_refused():
    from pymongo.errors import OperationFailure

    coll = FakeSearchIndexes(fail_create=OperationFailure("quantization not supported"))
    await chunks._ensure_vector_index(_db(coll), chunks._vector_index_definition(768, "scalar"))
    assert coll.created == [chunks._vector_index_definition(768, "none")]


async def test_index_errors_never_block_startup(monkeypatch):
    from pymongo.errors import OperationFailure

    monkeypatch.setattr(get_settings(), "vector_search", "atlas")
    coll = FakeSearchIndexes(
        existing=chunks._vector_index_definition(768, "none"),
        fail_update=OperationFailure('An index named "child_embedding" is already defined'),
    )
    await chunks.ensure_indexes(_db(coll))  # 不抛: 记一条 L0211, 旧索引照常服务
