"""测试夹具.

注意这里用的是**真实的 MongoDB** (跑在 docker compose 里), 不是 mock.
对数据访问层来说, mock 掉数据库的测试基本等于没测 - 索引, 查询语义,
ObjectId 转换这些最容易出错的地方全被 mock 绕过去了.
代价是测试需要 `docker compose up -d mongo`, 这是值得的.
"""

import os
from collections.abc import AsyncIterator, Awaitable, Iterator, Sequence
from datetime import timedelta

import pytest
from httpx import ASGITransport, AsyncClient, Response

# 几个会话 (worktree) 同时跑测试时各用各的库: ASKFOLIO_TEST_DB_NAME=askfolio_test_xxx uv run pytest (每次开头会清空整个库)
os.environ["ASKFOLIO_DB_NAME"] = os.environ.get("ASKFOLIO_TEST_DB_NAME", "askfolio_test")
# 后台 worker 不跑, 测试里手动调 run_once 推进状态机
os.environ["ASKFOLIO_WORKER_ENABLED"] = "false"
# 问答默认全走快路 (检索一次就回答): 测试里没有 embedder, 检索结果是空的, 按规则会交给智能体.
# 测智能体的测试自己打开 (test_ask_agent.py)
os.environ["ASKFOLIO_ASK_AGENT"] = "off"
# 回答缓存默认关: 很多测试同一个问题问好几次, 要的是每次都真的调 (假) 模型. 测缓存的测试自己打开 (test_answer_cache.py)
os.environ["ASKFOLIO_ANSWER_CACHE_SECONDS"] = "0"
# 图谱抽取的缓存同理: 几个测试用同样的原文建图, 要的是每次都真的调 (假) 模型. 测缓存的测试自己打开
os.environ["ASKFOLIO_GRAPH_EXTRACT_CACHE_SECONDS"] = "0"
# 配置默认按线上处理 (缺服务间密钥会拒绝启动), 测试是开发环境
os.environ["ASKFOLIO_ENVIRONMENT"] = "development"
# 星星默认只在开发环境开; 已有的额度测试测的是原来的三个计数. 测星星的测试自己打开 (test_stars.py)
os.environ["ASKFOLIO_STARS_ENABLED"] = "false"

from app.core import db as database
from app.core import kv
from app.core.config import Settings, get_settings

# 测试不读 services/api/.env: 那是本地开发用的配置, 里面可能有真的 LLM key.
# 读了的话, "没配平台 key" 这类测试会拿着真 key 去调模型 (花额度, 结果也不稳定).
# 测试需要的配置都在上面用环境变量设, 或在测试里用 monkeypatch 设
Settings.model_config["env_file"] = None
# 每次开头清空整个库: 名字必须以 askfolio_test 开头, 防止手误指到开发库
assert os.environ["ASKFOLIO_DB_NAME"].startswith("askfolio_test"), "ASKFOLIO_TEST_DB_NAME must start with askfolio_test"
from app.core.errors import LLMUnavailableError  # noqa: E402
from app.indexes import ensure_all_indexes  # noqa: E402
from app.llm import (  # noqa: E402
    DEFAULT_OPTIONS,
    ChatMessage,
    Completion,
    GenerationOptions,
    StreamEvent,
    TextDelta,
    get_gateway_factory,
    get_llm,
)
from app.main import app  # noqa: E402
from app.modules.documents.jobs import worker  # noqa: E402


@pytest.fixture
async def client():
    get_settings.cache_clear()
    settings = get_settings()
    await database.connect(settings.mongo_url, settings.db_name)
    db = database.get_db()
    # 每个测试都从干净的库开始, 测试之间不许互相影响.
    # 测试库 (askfolio_test) 里的集合全删: 新加的集合不用记得来这里登记
    for name in await db.list_collection_names():
        await db.drop_collection(name)
    # 索引也要建: 唯一索引是幂等逻辑的一部分, 没有它, 去重测试测的就是假的
    await ensure_all_indexes(db)
    # 共享状态 (app/core/kv): 每个测试一个新的事件循环, Redis 的连接池不能跨循环用, 重新建一个;
    # 用 Redis 跑整套测试时 (ASKFOLIO_REDIS_URL), 也和 MongoDB 一样每个测试清空
    kv.reset()
    if settings.redis_url is not None:
        await kv.get()._r.flushdb()  # type: ignore[attr-defined]
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as c:
        yield c
    await kv.close()
    await database.disconnect()


@pytest.fixture
def db(client):
    """依赖 client, 保证连接已经建好, 集合已经清空."""
    return database.get_db()


# - 所有测试共用的身份和请求辅助 -

ALICE, BOB = "github:1", "github:2"


def as_user(user_id: str) -> dict[str, str]:
    return {"X-User-Id": user_id}


async def code(request: Awaitable[Response]) -> int:
    """await 一个请求, 只取状态码. 权限矩阵里大部分断言只关心状态码."""
    return (await request).status_code


async def make_kb(client, visibility="private", *, user=ALICE, name="kb") -> str:
    r = await client.post(
        "/knowledge-bases", json={"name": name, "visibility": visibility}, headers=as_user(user)
    )
    assert r.status_code == 201
    return str(r.json()["data"]["id"])


async def upload(client, kb_id, name="a.md", data=b"# hello", *, user=ALICE) -> Response:
    return await client.post(
        f"/knowledge-bases/{kb_id}/documents",
        files={"file": (name, data, "application/octet-stream")},
        headers=as_user(user),
    )


# - 后台 worker: 测试里不开后台循环, 手动推进 -

LEASE = timedelta(seconds=60)


async def run_worker(db, **kwargs) -> bool:
    """让 worker 处理一个任务, 返回有没有领到任务 (False = 队列空了).

    kwargs 原样传给 worker.run_once: handlers (换掉真实的处理函数), now (模拟时间流逝).
    """
    return await worker.run_once(db, worker_id="w1", lease=LEASE, **kwargs)


# - 假 LLM: 测试不调真模型 -


class FakeLLM:
    """按剧本吐出文字; fail_at 指定在第几个 delta 之前抛错 (0 = 流开始前)."""

    def __init__(
        self, chunks: list[str], *, fail_at: int | None = None, error: Exception | None = None
    ) -> None:
        self.chunks = chunks
        self.fail_at = fail_at
        self.error = error or LLMUnavailableError("LLM is busy (HTTP 529)")
        self.calls: list[tuple[str, Sequence[ChatMessage]]] = []
        # 每次请求收到的生成参数 (temperature, 回答长度上限)
        self.options: list[GenerationOptions] = []
        self.closed = False

    async def stream(
        self,
        *,
        system: str,
        messages: Sequence[ChatMessage],
        options: GenerationOptions = DEFAULT_OPTIONS,
    ) -> AsyncIterator[StreamEvent]:
        self.calls.append((system, messages))
        self.options.append(options)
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
    """use_llm(FakeLLM([...])): 这个测试里的 get_llm 换成假实现, 测试结束自动还原."""

    def install(fake: FakeLLM) -> FakeLLM:
        app.dependency_overrides[get_llm] = lambda: fake
        return fake

    yield install
    app.dependency_overrides.pop(get_llm, None)


@pytest.fixture
def use_own_llm() -> Iterator:
    """use_own_llm(FakeLLM([...])): 用户自己的 key 建出来的网关换成假实现.

    返回的列表记录每次建网关的参数 (服务商, 模型, key), 用来断言 "用的是谁的 key".
    """
    built: list[tuple[str, str, str]] = []

    def install(fake: FakeLLM) -> list[tuple[str, str, str]]:
        def factory(provider: str, model: str, api_key: str) -> FakeLLM:
            built.append((provider, model, api_key))
            return fake

        app.dependency_overrides[get_gateway_factory] = lambda: factory
        return built

    yield install
    app.dependency_overrides.pop(get_gateway_factory, None)


class FakeEmbedder:
    """不联网的 embedding: 按单词计数, 每个词散列到 64 维里的一维, 再归一化.

    用词相同的两段文字向量就相近, 完全不相关的接近 0 - 足够测 "检索能不能找对文档".
    fail: 设成一个异常时每次调用都抛它 (模拟 embedding 服务不可用).
    """

    def __init__(self, fail: Exception | None = None) -> None:
        self.fail = fail
        self.calls: list[list[str]] = []

    async def embed(self, texts, *, patient=False):
        self.calls.append(list(texts))
        if self.fail is not None:
            raise self.fail
        return [self.vector(t) for t in texts]

    @staticmethod
    def vector(text: str) -> list[float]:
        import re
        import zlib

        from app.llm.embeddings import normalize

        v = [0.0] * 64
        for word in re.findall(r"[a-z0-9]+", text.lower()):
            v[zlib.crc32(word.encode()) % 64] += 1.0
        return normalize(v)


@pytest.fixture(autouse=True)
def everyone_is_app_user() -> Iterator[None]:
    """免费问答的次数按「在 App 里登录过没有」分 (网页 3 次 / App 6 次). 别的测试按 App 用户算 (6 次);
    测这条规则的测试用 real_app_user_check 把真的判断装回来 (见 test_llm_settings.py)."""
    from app.modules.auth import api as auth_api
    from app.modules.settings import api as settings_api

    async def yes(db, user_id) -> bool:  # noqa: ANN001
        return True

    settings_api.use_app_user_check(yes)
    yield
    settings_api.use_app_user_check(auth_api.is_app_user)


@pytest.fixture
def real_app_user_check() -> None:
    from app.modules.auth import api as auth_api
    from app.modules.settings import api as settings_api

    settings_api.use_app_user_check(auth_api.is_app_user)


@pytest.fixture(autouse=True)
def learn_open_to_everyone() -> Iterator[None]:
    """测 Learn 本身的测试不关心「是不是 App 用户」: 默认放行.
    测这道门的测试用 app_gate 把真的检查装回来 (见 test_app_unlock.py)."""
    from app.modules.learn.router import require_app_user

    app.dependency_overrides[require_app_user] = lambda: None
    yield
    app.dependency_overrides.pop(require_app_user, None)


@pytest.fixture
def app_gate() -> None:
    """这个测试里 Learn 的门是真的: 只有 App 用户能进."""
    from app.modules.learn.router import require_app_user

    app.dependency_overrides.pop(require_app_user, None)


@pytest.fixture(autouse=True)
def no_embedder(monkeypatch) -> None:
    """默认没有 embedder: 测试绝不调真实的 embedding 接口 (哪怕本机环境变量里有 key).
    需要检索的测试用 use_embedder 换成假的."""
    from app.llm import embeddings

    monkeypatch.setattr(embeddings, "get_embedder", lambda: None)


@pytest.fixture(autouse=True)
def no_reranker(monkeypatch) -> None:
    """默认不重排: 测试绝不调真实的重排接口. 需要的测试自己换成假的 (见 test_retrieval.py)."""
    from app.modules.documents.services import retrieval as retriever

    monkeypatch.setattr(retriever, "get_reranker", lambda: None)


@pytest.fixture
def use_embedder(monkeypatch) -> Iterator:
    """use_embedder(FakeEmbedder()): 索引和检索都用这个假 embedder.

    不用这个 fixture 时没有 embedder (见 no_embedder).
    """
    from app.llm import embeddings

    def install(fake: FakeEmbedder) -> FakeEmbedder:
        monkeypatch.setattr(embeddings, "get_embedder", lambda: fake)
        return fake

    yield install
