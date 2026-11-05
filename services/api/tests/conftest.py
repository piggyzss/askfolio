"""测试夹具。

注意这里用的是**真实的 MongoDB**（跑在 docker compose 里），不是 mock。
对数据访问层来说，mock 掉数据库的测试基本等于没测 —— 索引、查询语义、
ObjectId 转换这些最容易出错的地方全被 mock 绕过去了。
代价是测试需要 `docker compose up -d mongo`，这是值得的。
"""

import os
from collections.abc import AsyncIterator, Awaitable, Iterator, Sequence

import pytest
from httpx import ASGITransport, AsyncClient, Response

os.environ["ASKFOLIO_DB_NAME"] = "askfolio_test"
# 后台 worker 不跑，测试里手动调 run_once 推进状态机
os.environ["ASKFOLIO_WORKER_ENABLED"] = "false"

from app import db as database  # noqa: E402
from app.config import get_settings  # noqa: E402
from app.errors import LLMUnavailableError  # noqa: E402
from app.llm import ChatMessage, Completion, StreamEvent, TextDelta, get_llm  # noqa: E402
from app.main import app  # noqa: E402
from app.repositories import documents as doc_repo  # noqa: E402
from app.repositories import jobs as job_repo  # noqa: E402
from app.repositories import knowledge_bases as kb_repo  # noqa: E402

COLLECTIONS = ["knowledge_bases", "documents", "document_blobs", "jobs"]


@pytest.fixture
async def client():
    get_settings.cache_clear()
    settings = get_settings()
    await database.connect(settings.mongo_url, settings.db_name)
    db = database.get_db()
    # 每个测试都从干净的库开始，测试之间不许互相影响
    for name in COLLECTIONS:
        await db.drop_collection(name)
    # 索引也要建：唯一索引是幂等逻辑的一部分，没有它，去重测试测的就是假的
    for repo in (kb_repo, doc_repo, job_repo):
        await repo.ensure_indexes(db)
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as c:
        yield c
    await database.disconnect()


@pytest.fixture
def db(client):
    """依赖 client，保证连接已经建好、集合已经清空。"""
    return database.get_db()


# —— 所有测试共用的身份和请求辅助 ——

ALICE, BOB = "github:1", "github:2"


def as_user(user_id: str) -> dict[str, str]:
    return {"X-User-Id": user_id}


async def code(request: Awaitable[Response]) -> int:
    """await 一个请求，只取状态码。权限矩阵里大部分断言只关心状态码。"""
    return (await request).status_code


async def make_kb(client, visibility="private", *, user=ALICE, name="kb") -> str:
    r = await client.post(
        "/knowledge-bases", json={"name": name, "visibility": visibility}, headers=as_user(user)
    )
    assert r.status_code == 201
    return str(r.json()["id"])


async def upload(client, kb_id, name="a.md", data=b"# hello", *, user=ALICE) -> Response:
    return await client.post(
        f"/knowledge-bases/{kb_id}/documents",
        files={"file": (name, data, "application/octet-stream")},
        headers=as_user(user),
    )


# —— 假 LLM：测试不调真模型 ——


class FakeLLM:
    """按剧本吐出文字；fail_at 指定在第几个 delta 之前抛错（0 = 流开始前）。"""

    def __init__(
        self, chunks: list[str], *, fail_at: int | None = None, error: Exception | None = None
    ) -> None:
        self.chunks = chunks
        self.fail_at = fail_at
        self.error = error or LLMUnavailableError("LLM is busy (HTTP 529)")
        self.calls: list[tuple[str, Sequence[ChatMessage]]] = []
        self.closed = False

    async def stream(
        self, *, system: str, messages: Sequence[ChatMessage]
    ) -> AsyncIterator[StreamEvent]:
        self.calls.append((system, messages))
        try:
            for i, chunk in enumerate(self.chunks):
                if i == self.fail_at:
                    raise self.error
                yield TextDelta(chunk)
            if self.fail_at == len(self.chunks):
                raise self.error
            yield Completion(
                model="fake-model", stop_reason="end_turn", input_tokens=12, output_tokens=3
            )
        finally:
            self.closed = True


@pytest.fixture
def use_llm() -> Iterator:
    """use_llm(FakeLLM([...]))：这个测试里的 get_llm 换成假实现，测试结束自动还原。"""

    def install(fake: FakeLLM) -> FakeLLM:
        app.dependency_overrides[get_llm] = lambda: fake
        return fake

    yield install
    app.dependency_overrides.pop(get_llm, None)
