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

from app import db as database  # noqa: E402
from app.config import get_settings  # noqa: E402
from app.main import app  # noqa: E402


@pytest.fixture
async def client():
    get_settings.cache_clear()
    settings = get_settings()
    await database.connect(settings.mongo_url, settings.db_name)
    # 每个测试都从干净的库开始，测试之间不许互相影响
    await database.get_db().drop_collection("knowledge_bases")
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as c:
        yield c
    await database.disconnect()


def as_user(user_id: str) -> dict[str, str]:
    return {"X-User-Id": user_id}
