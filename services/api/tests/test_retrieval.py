"""检索 (Day 6): 索引时给子块算向量, 提问时按意思找到相关段落, 带着引用编号交给模型, 来源发给前端.

embedding 用 conftest 里的 FakeEmbedder (按单词计数): 用词相同就相近, 不联网.
"""

from app.errors import LLMUnavailableError
from app.services.ask import SYSTEM_PROMPT
from bson import ObjectId
from tests.conftest import ALICE, BOB, FakeEmbedder, FakeLLM, as_user, make_kb, run_worker, upload
from tests.test_ask import ask, parse_sse

DEPLOY = b"# Deploy\n\nDeploy the api to railway. Set the railway variables, then push to deploy."
COOKING = b"# Pasta\n\nBoil water, add salt, cook the pasta for nine minutes, drain the pasta."


async def kb_with(client, db, *docs: tuple[str, bytes], user: str = ALICE) -> str:
    kb_id = await make_kb(client, user=user)
    for name, data in docs:
        await upload(client, kb_id, name, data, user=user)
        assert await run_worker(db)
    return kb_id


async def test_indexing_stores_a_vector_on_every_child_chunk(client, db, use_embedder):
    use_embedder(FakeEmbedder())
    await kb_with(client, db, ("deploy.md", DEPLOY))

    children = await db.child_chunks.find().to_list(None)
    assert children and all(len(c["embedding"]) == 64 for c in children)


async def test_embedding_failure_retries_the_job_instead_of_marking_ready(client, db, use_embedder):
    use_embedder(FakeEmbedder(fail=LLMUnavailableError("embedding busy")))
    kb_id = await make_kb(client)
    doc_id = (await upload(client, kb_id, "deploy.md", DEPLOY)).json()["data"]["id"]
    assert await run_worker(db)

    doc = await db.documents.find_one({"_id": ObjectId(doc_id)})
    job = await db.jobs.find_one({"doc_id": doc_id})
    # 没算出向量就不算处理完: 文档不是 ready, 任务按退避等着重试
    assert doc["status"] != "ready"
    assert job["attempts"] == 1 and job["status"] == "queued" and job["last_error"]


async def test_answer_uses_the_relevant_document_and_sends_its_source(
    client, db, use_llm, use_embedder
):
    use_embedder(FakeEmbedder())
    fake = use_llm(FakeLLM(["Use railway [1]."]))
    kb_id = await kb_with(client, db, ("deploy.md", DEPLOY), ("pasta.md", COOKING))

    r = await ask(client, kb_id, "how do I deploy the api to railway?")

    events = parse_sse(r.text)
    kind, data = events[0]
    assert kind == "sources"
    [source] = data["items"]
    assert source["n"] == 1 and source["filename"] == "deploy.md"
    # 引用锚点是原文里的字符区间
    assert source["char_start"] == 0 and source["char_end"] == len(DEPLOY.decode())

    [(system, messages)] = fake.calls
    assert system.startswith(SYSTEM_PROMPT)
    prompt = messages[0].content
    assert "[1] deploy.md" in prompt and "railway variables" in prompt
    # 不相关的文档不进上下文
    assert "pasta" not in prompt.lower().split("question:")[0]


async def test_no_relevant_passage_means_empty_context(client, db, use_llm, use_embedder):
    use_embedder(FakeEmbedder())
    fake = use_llm(FakeLLM(["I couldn't find that in your documents."]))
    kb_id = await kb_with(client, db, ("pasta.md", COOKING))

    r = await ask(client, kb_id, "what is the capital of mongolia?")

    assert parse_sse(r.text)[0] == ("sources", {"items": []})
    # 上下文明确告诉模型 "没有匹配的段落", 系统提示词要求它这时说找不到
    assert "No passages in this knowledge base match" in fake.calls[0][1][0].content


async def test_retrieval_never_crosses_knowledge_bases_or_owners(client, db, use_llm, use_embedder):
    use_embedder(FakeEmbedder())
    fake = use_llm(FakeLLM(["ok"]))
    # 同一个人的另一个知识库, 和别人的知识库, 都有一模一样的内容
    await kb_with(client, db, ("deploy.md", DEPLOY))
    await kb_with(client, db, ("deploy.md", DEPLOY), user=BOB)
    mine = await kb_with(client, db, ("pasta.md", COOKING))

    r = await ask(client, mine, "how do I deploy the api to railway?")

    assert parse_sse(r.text)[0] == ("sources", {"items": []})
    assert "railway variables" not in fake.calls[0][1][0].content


async def test_history_keeps_sources_and_marks_deleted_documents(
    client, db, use_llm, use_embedder
):
    use_embedder(FakeEmbedder())
    use_llm(FakeLLM(["Use railway [1]."]))
    kb_id = await kb_with(client, db, ("deploy.md", DEPLOY))
    r = await ask(client, kb_id, "how do I deploy the api to railway?")
    sources = parse_sse(r.text)[0][1]["items"]

    async def history_sources():
        r = await client.get(f"/knowledge-bases/{kb_id}/history", headers=as_user(ALICE))
        return r.json()["data"]["items"][0]["sources"]

    [kept] = await history_sources()
    assert kept["filename"] == "deploy.md" and kept["deleted"] is False

    await client.delete(f"/documents/{sources[0]['doc_id']}", headers=as_user(ALICE))
    [gone] = await history_sources()
    # 文档删了, 历史里的来源还在 (文件名是当时的快照), 标成 deleted
    assert gone["filename"] == "deploy.md" and gone["deleted"] is True


async def test_backfill_queues_old_documents_once(client, db, use_embedder):
    """检索上线前处理好的文档 (子块没有向量): 补算脚本排队, 跑完就有向量; 再跑不会重复排队."""
    from app.services.indexing import backfill_embeddings

    kb_id = await kb_with(client, db, ("deploy.md", DEPLOY))  # 这时还没有 embedder: 没有向量
    assert await db.child_chunks.count_documents({"embedding": {"$exists": True}}) == 0

    use_embedder(FakeEmbedder())
    assert await backfill_embeddings(db) == 1
    assert await run_worker(db)
    assert await db.child_chunks.count_documents({"embedding": {"$exists": False}}) == 0
    assert await backfill_embeddings(db) == 0
    doc = await db.documents.find_one({"kb_id": kb_id})
    assert doc["status"] == "ready"


def test_rate_limit_wait_comes_from_the_provider():
    """被限流时等多久: 先看 Retry-After 头, 再看 Gemini 写在错误信息里的 "retry in Xs",

    都没有就 30 秒.
    """
    import httpx
    import openai
    from app.llm.embeddings import _retry_after

    def error(message: str, headers: dict[str, str] | None = None) -> openai.RateLimitError:
        request = httpx.Request("POST", "https://example.test/embeddings")
        response = httpx.Response(429, request=request, headers=headers or {})
        return openai.RateLimitError(message, response=response, body=None)

    assert _retry_after(error("slow down", {"retry-after": "7"})) == 7
    assert _retry_after(error("Quota exceeded. Please retry in 25.2s.")) == 25.2
    assert _retry_after(error("Quota exceeded.")) == 30.0


async def test_failed_backfill_keeps_the_document_ready_and_retries_next_start(
    client, db, use_embedder
):
    """补算向量失败 (比如一直被限流) 不能把本来能用的文档标成 failed; 再跑一次补算脚本会重新排队."""
    from datetime import UTC, datetime, timedelta

    from app.services.indexing import backfill_embeddings

    kb_id = await kb_with(client, db, ("deploy.md", DEPLOY))
    use_embedder(FakeEmbedder(fail=LLMUnavailableError("embedding busy")))
    assert await backfill_embeddings(db) == 1
    later = datetime.now(UTC)
    for _ in range(3):  # 用完 3 次重试
        later += timedelta(minutes=5)
        assert await run_worker(db, now=later)

    doc = await db.documents.find_one({"kb_id": kb_id})
    assert doc["status"] == "ready"
    job = await db.jobs.find_one({"kind": "embed_document"})
    assert job["status"] == "failed"

    # 再跑一次补算: embedding 好了, 失败的补算任务重新排队, 这次算完
    use_embedder(FakeEmbedder())
    assert await backfill_embeddings(db) == 1
    assert await run_worker(db, now=later + timedelta(minutes=5))
    assert await db.child_chunks.count_documents({"embedding": {"$exists": False}}) == 0
