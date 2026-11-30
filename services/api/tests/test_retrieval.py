"""检索 (Day 6): 索引时给子块算向量, 提问时按意思找到相关段落, 带着引用编号交给模型, 来源发给前端.

embedding 用 conftest 里的 FakeEmbedder (按单词计数): 用词相同就相近, 不联网.
"""

from app.core.config import get_settings
from app.core.errors import LLMUnavailableError
from app.modules.ask.services.prompt import SYSTEM_PROMPT
from app.modules.documents.index.repositories import chunks
from app.modules.documents.services import retrieval as retriever
from bson import ObjectId
from tests.ask_helpers import ask, parse_sse
from tests.conftest import ALICE, BOB, FakeEmbedder, FakeLLM, as_user, make_kb, run_worker, upload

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
    assert children and all(len(chunks.unpack(c["embedding"])) == 64 for c in children)
    # 每块记下是哪个模型算的: 换模型时靠它找出要重算的块 (scripts/embedding_models.py)
    assert all(c["embedding_model"] == get_settings().embedding_model for c in children)


async def test_embedding_models_are_counted_and_old_chunks_backfilled(client, db, use_embedder):
    from app.modules.documents.index.repositories import chunks
    from scripts.embedding_models import describe

    use_embedder(FakeEmbedder())
    await kb_with(client, db, ("deploy.md", DEPLOY), ("pasta.md", COOKING))
    current = get_settings().embedding_model
    total = await db.child_chunks.count_documents({})
    # 假装有一块是 2026-11-28 以前算的 (没记模型), 一块是别的模型算的
    first, second = await db.child_chunks.find().limit(2).to_list(None)
    await db.child_chunks.update_one({"_id": first["_id"]}, {"$unset": {"embedding_model": ""}})
    await db.child_chunks.update_one({"_id": second["_id"]}, {"$set": {"embedding_model": "old-model"}})

    counts = await chunks.count_by_embedding_model(db)
    assert counts == {None: 1, "old-model": 1} | ({current: total - 2} if total > 2 else {})
    report = "\n".join(describe(counts, current))
    assert "STALE" in report and "not recorded" in report

    assert await chunks.backfill_embedding_model(db, current) == 1  # 只补没记的那块
    assert await chunks.count_by_embedding_model(db) == {current: total - 1, "old-model": 1}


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


# --------------------------Day 8: 混合检索, 重排, 上下文标签--------------------------

ERROR_CODES = b"# Errors\n\nError 4090102 means a duplicate filename in the knowledge base."


class FakeReranker:
    """按给定的打分规则重排; fail 设成异常时每次都抛它 (模拟重排服务超时)."""

    name = "fake"

    def __init__(self, score=None, fail: Exception | None = None) -> None:
        self.score = score
        self.fail = fail

    async def rerank(self, query, documents):
        if self.fail is not None:
            raise self.fail
        return [self.score(d) for d in documents]


async def test_hybrid_finds_an_exact_code_that_vector_search_scores_too_low(
    client, db, use_llm, use_embedder, monkeypatch
):
    use_embedder(FakeEmbedder())
    use_llm(FakeLLM(["ok [1]."]))
    kb_id = await kb_with(client, db, ("deploy.md", DEPLOY), ("errors.md", ERROR_CODES))
    question = "deploy the api to railway, then I got error 4090102"
    settings = get_settings()
    # 单独看混合检索: 关掉标识符放行 (否则 4090102 在门槛那一步就被放行了)
    monkeypatch.setattr(settings, "retrieval_exact_match", False)

    # 只用向量: errors.md 和问题只有两个词重合, 相似度不到阈值, 被挡在外面
    r = await ask(client, kb_id, question)
    assert [s["filename"] for s in parse_sse(r.text)[0][1]["items"]] == ["deploy.md"]

    # 混合检索: 关键词那一路按 4090102 找到了它
    monkeypatch.setattr(settings, "retrieval_mode", "hybrid")
    monkeypatch.setattr(settings, "retrieval_min_score_scope", "question")
    r = await ask(client, kb_id, question)
    names = {s["filename"] for s in parse_sse(r.text)[0][1]["items"]}
    assert names == {"deploy.md", "errors.md"}


async def test_reranker_decides_which_passage_comes_first(
    client, db, use_llm, use_embedder, monkeypatch
):
    use_embedder(FakeEmbedder())
    use_llm(FakeLLM(["ok [1]."]))
    kb_id = await kb_with(client, db, ("deploy.md", DEPLOY), ("errors.md", ERROR_CODES))
    settings = get_settings()
    monkeypatch.setattr(settings, "retrieval_mode", "hybrid")
    monkeypatch.setattr(settings, "retrieval_min_score_scope", "question")
    reranker = FakeReranker(score=lambda text: 10.0 if "4090102" in text else 1.0)
    monkeypatch.setattr(retriever, "get_reranker", lambda: reranker)

    r = await ask(client, kb_id, "deploy the api to railway, then I got error 4090102")

    # 重排把 errors.md 排到了第一, 它就是 [1]
    assert parse_sse(r.text)[0][1]["items"][0]["filename"] == "errors.md"


async def test_rerank_failure_falls_back_to_retrieval_order(
    client, db, use_llm, use_embedder, monkeypatch
):
    use_embedder(FakeEmbedder())
    use_llm(FakeLLM(["Use railway [1]."]))
    kb_id = await kb_with(client, db, ("deploy.md", DEPLOY))
    reranker = FakeReranker(fail=LLMUnavailableError("rerank timed out"))
    monkeypatch.setattr(retriever, "get_reranker", lambda: reranker)

    r = await ask(client, kb_id, "how do I deploy the api to railway?")

    # 重排挂了, 提问照常: 用向量检索的顺序
    assert parse_sse(r.text)[0][1]["items"][0]["filename"] == "deploy.md"


async def test_context_headers_change_only_what_gets_embedded(
    client, db, use_embedder, monkeypatch
):
    fake = use_embedder(FakeEmbedder())
    monkeypatch.setattr(get_settings(), "chunk_context_headers", True)
    await kb_with(client, db, ("deploy.md", DEPLOY))

    [embedded] = fake.calls[0]
    # 块本身从 "# Deploy" 开始, 标题已经在正文里: 标签只有文件名
    assert embedded == "deploy.md\n\n" + DEPLOY.decode()
    # 存进库里的块还是原文 (引用溯源靠它)
    [child] = await db.child_chunks.find().to_list(None)
    assert child["text"] == DEPLOY.decode()


async def test_exact_code_in_the_knowledge_base_passes_the_gate(
    client, db, use_llm, use_embedder, monkeypatch
):
    use_embedder(FakeEmbedder())
    use_llm(FakeLLM(["ok [1]."]))
    kb_id = await kb_with(client, db, ("errors.md", ERROR_CODES))
    settings = get_settings()
    monkeypatch.setattr(settings, "retrieval_exact_match", False)
    # 向量只对上一个词, 分数远低于阈值
    question = "what about 4090102 then"

    r = await ask(client, kb_id, question)
    assert parse_sse(r.text)[0][1]["items"] == []

    # 打开标识符放行: 4090102 在知识库里原样出现, 放行
    monkeypatch.setattr(settings, "retrieval_exact_match", True)
    r = await ask(client, kb_id, question)
    assert [s["filename"] for s in parse_sse(r.text)[0][1]["items"]] == ["errors.md"]

    # 不存在的编号照样拦住
    r = await ask(client, kb_id, "what about 4290301 then")
    assert parse_sse(r.text)[0][1]["items"] == []


# - 缓存 (问题的向量 + 检索结果, 按知识库的内容版本号作废) -


async def test_same_question_is_served_from_cache_without_embedding_again(client, db, use_embedder):
    fake = use_embedder(FakeEmbedder())
    kb_id = await kb_with(client, db, ("deploy.md", DEPLOY))
    fake.calls.clear()

    first = await retriever.retrieve(db, ALICE, kb_id, "how do I deploy the api to railway?")
    second = await retriever.retrieve(db, ALICE, kb_id, "how do I deploy the api to railway?")

    assert first == second and first.sources
    assert len(fake.calls) == 1  # 第二次: 检索结果直接从缓存来, 连向量都不用算


async def test_adding_a_document_invalidates_cached_results(client, db, use_embedder):
    use_embedder(FakeEmbedder())
    kb_id = await kb_with(client, db, ("pasta.md", COOKING))
    question = "how do I deploy the api to railway?"
    assert (await retriever.retrieve(db, ALICE, kb_id, question)).sources == []

    await upload(client, kb_id, "deploy.md", DEPLOY)
    assert await run_worker(db)  # 写块 → 内容版本号加一

    found = await retriever.retrieve(db, ALICE, kb_id, question)
    assert [s.filename for s in found.sources] == ["deploy.md"]


async def test_deleting_a_document_invalidates_cached_results(client, db, use_embedder):
    use_embedder(FakeEmbedder())
    kb_id = await kb_with(client, db, ("deploy.md", DEPLOY))
    question = "how do I deploy the api to railway?"
    found = await retriever.retrieve(db, ALICE, kb_id, question)
    assert found.sources

    r = await client.delete(f"/documents/{found.sources[0].doc_id}", headers=as_user(ALICE))
    assert r.status_code == 204

    assert (await retriever.retrieve(db, ALICE, kb_id, question)).sources == []


async def test_question_vectors_are_shared_across_knowledge_bases(client, db, use_embedder):
    fake = use_embedder(FakeEmbedder())
    a = await kb_with(client, db, ("deploy.md", DEPLOY))
    b = await kb_with(client, db, ("pasta.md", COOKING))
    fake.calls.clear()

    await retriever.retrieve(db, ALICE, a, "boil the pasta")
    await retriever.retrieve(db, ALICE, b, "boil the pasta")

    assert len(fake.calls) == 1  # 同一句话的向量只算一次 (检索结果按知识库各存一份)


async def test_changing_retrieval_settings_bypasses_old_results(client, db, use_embedder, monkeypatch):
    use_embedder(FakeEmbedder())
    kb_id = await kb_with(client, db, ("deploy.md", DEPLOY))
    question = "how do I deploy the api to railway?"
    assert (await retriever.retrieve(db, ALICE, kb_id, question)).sources

    monkeypatch.setattr(get_settings(), "retrieval_min_score", 0.999)  # 调高门槛: 旧结果不能再用

    assert (await retriever.retrieve(db, ALICE, kb_id, question)).sources == []
