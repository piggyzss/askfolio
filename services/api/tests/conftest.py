"""测试夹具。

注意这里用的是**真实的 MongoDB**（跑在 docker compose 里），不是 mock。
对数据访问层来说，mock 掉数据库的测试基本等于没测 —— 索引、查询语义、
ObjectId 转换这些最容易出错的地方全被 mock 绕过去了。
代价是测试需要 `docker compose up -d mongo`，这是值得的。
"""

import os

import pytest
from httpx import ASGITransport, AsyncClient

os.environ["ATLAS_DB_NAME"] = "atlas_test"
# 后台 worker 不跑，测试里手动调 run_once 推进状态机
os.environ["ATLAS_WORKER_ENABLED"] = "false"

from app import db as database  # noqa: E402
from app.config import get_settings  # noqa: E402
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


def as_user(user_id: str) -> dict[str, str]:
    return {"X-User-Id": user_id}


@pytest.fixture
def db(client):
    """依赖 client，保证连接已经建好、集合已经清空。"""
    return database.get_db()
