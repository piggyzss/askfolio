"""App 一打开就问的配置 (GET /app/config): 不用登录; 最低版本和功能开关以后端配置为准."""

import pytest
from app.core.config import Settings, get_settings


async def test_no_login_needed_and_defaults(client):
    r = await client.get("/app/config")  # 不带任何身份
    assert r.status_code == 200
    data = r.json()["data"]
    assert data["min_app_version"] is None  # 默认不拦
    assert isinstance(data["photo_upload"], bool)


async def test_reflects_settings(client, monkeypatch):
    monkeypatch.setattr(get_settings(), "min_app_version", "1.0.2")
    monkeypatch.setattr(get_settings(), "photo_upload_enabled", False)
    data = (await client.get("/app/config")).json()["data"]
    assert data == {"min_app_version": "1.0.2", "photo_upload": False}


@pytest.mark.parametrize("bad", ["v1.2", "1.2-beta", "1..2", ""])
def test_bad_version_refused_at_startup(bad):
    with pytest.raises(ValueError):
        Settings(min_app_version=bad)
