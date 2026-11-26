"""切块落库: 上传 → worker 切分 → 块写进两个集合, 查看页能按区间对回原文. 用真实的 MongoDB."""

from types import SimpleNamespace

from app.modules.documents.index.repositories import chunks as chunk_repo
from app.modules.documents.index.services.indexing import index_document
from app.modules.documents.repositories import documents as doc_repo
from app.rag.splitter import split
from tests.conftest import ALICE, BOB, as_user, code, make_kb, run_worker, upload

# 足够长, 默认上限下也能切出好几个父块
LONG_DOC = "".join(
    f"## Section {n}\n\n" + f"Paragraph {n} talks about one idea in plain words. " * 40 + "\n\n"
    for n in range(12)
).encode()


async def index(client, db, data=LONG_DOC, *, kb_id=None) -> str:
    kb_id = kb_id or await make_kb(client)
    doc_id = str((await upload(client, kb_id, data=data)).json()["data"]["id"])
    assert await run_worker(db)
    return doc_id


async def counts(db, doc_id: str) -> tuple[int, int]:
    return (
        await db["parent_chunks"].count_documents({"doc_id": doc_id}),
        await db["child_chunks"].count_documents({"doc_id": doc_id}),
    )


async def test_chunks_are_stored_and_map_back_to_the_text(client, db):
    doc_id = await index(client, db)
    h = as_user(ALICE)
    doc = (await client.get(f"/documents/{doc_id}", headers=h)).json()["data"]
    text = (await client.get(f"/documents/{doc_id}/content", headers=h)).json()["data"]["text"]
    parents = (await client.get(f"/documents/{doc_id}/chunks", headers=h)).json()["data"]["items"]

    assert doc["status"] == "ready"
    assert len(parents) > 1
    assert doc["stats"] == {
        "chars": len(text),
        "parents": len(parents),
        "chunks": sum(len(p["children"]) for p in parents),
    }
    assert await counts(db, doc_id) == (doc["stats"]["parents"], doc["stats"]["chunks"])
    # 区间对得上原文: 前端就是这样从 /content 里截出每一块的
    for p in parents:
        assert text[p["char_start"] : p["char_end"]].startswith("## Section")
        for c in p["children"]:
            assert p["char_start"] <= c["char_start"] < c["char_end"] <= p["char_end"]


async def test_chunks_carry_kb_and_owner_for_filtered_search(client, db):
    kb_id = await make_kb(client)
    doc_id = await index(client, db, kb_id=kb_id)
    child = await db["child_chunks"].find_one({"doc_id": doc_id})
    assert (child["kb_id"], child["owner_id"], child["parent_seq"]) == (kb_id, ALICE, 0)


async def test_indexing_twice_gives_the_same_chunks(client, db):
    """至少一次投递: 同一个任务被再执行一遍, 块不会变成两份."""
    doc_id = await index(client, db)
    before = await counts(db, doc_id)
    await index_document(db, SimpleNamespace(doc_id=doc_id))  # handler 只用到任务里的 doc_id
    assert await counts(db, doc_id) == before


async def test_rewriting_with_fewer_chunks_removes_the_extra_ones(client, db):
    doc_id = await index(client, db)
    document = await doc_repo.get(db, doc_id)
    assert document is not None
    await chunk_repo.replace_for_document(db, document, split("# Short\n\nNow it is tiny."))
    assert await counts(db, doc_id) == (1, 1)


async def test_blank_file_fails_without_retry(client, db):
    doc_id = await index(client, db, data=b"  \n\n  ")
    body = (await client.get(f"/documents/{doc_id}", headers=as_user(ALICE))).json()["data"]
    assert body["status"] == "failed"
    assert "no text" in body["error"]


async def test_chunks_follow_document_permissions(client, db):
    kb_id = await make_kb(client)
    doc_id = await index(client, db, kb_id=kb_id)
    url = f"/documents/{doc_id}/chunks"
    assert await code(client.get(url, headers=as_user(BOB))) == 404
    await client.patch(
        f"/knowledge-bases/{kb_id}", json={"visibility": "public"}, headers=as_user(ALICE)
    )
    assert await code(client.get(url, headers=as_user(BOB))) == 200


async def test_deleting_a_document_deletes_its_chunks(client, db):
    doc_id = await index(client, db)
    await client.delete(f"/documents/{doc_id}", headers=as_user(ALICE))
    assert await counts(db, doc_id) == (0, 0)


async def test_deleting_a_knowledge_base_deletes_its_chunks(client, db):
    kb_id = await make_kb(client)
    doc_id = await index(client, db, kb_id=kb_id)
    await client.delete(f"/knowledge-bases/{kb_id}", headers=as_user(ALICE))
    assert await counts(db, doc_id) == (0, 0)


async def test_document_deleted_mid_indexing_leaves_no_orphan_chunks(client, db, monkeypatch):
    """最坏的时机: 索引已经在跑, 用户删掉了文档 (删除那一步的删块已经做完), 之后索引才把块写进去.

    处理函数写完块后会再确认一次文档还在, 不在就自己删掉 - 不留孤儿块占检索名额.
    """
    kb_id = await make_kb(client)
    doc_id = str((await upload(client, kb_id, data=LONG_DOC)).json()["data"]["id"])
    write = chunk_repo.replace_for_document

    async def user_deletes_then_write(db_, document, parents):
        r = await client.delete(f"/documents/{doc_id}", headers=as_user(ALICE))
        assert r.status_code == 204
        await write(db_, document, parents)

    monkeypatch.setattr(chunk_repo, "replace_for_document", user_deletes_then_write)
    assert await run_worker(db)
    assert await counts(db, doc_id) == (0, 0)
