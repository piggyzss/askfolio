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
    s = get_settings()
    monkeypatch.setattr(s, "min_app_version", "1.0.2")
    monkeypatch.setattr(s, "photo_upload_enabled", False)
    monkeypatch.setattr(s, "share_links_enabled", True)
    monkeypatch.setattr(s, "answer_language_choice", True)
    monkeypatch.setattr(s, "more_ways_enabled", False)
    data = (await client.get("/app/config")).json()["data"]
    assert data["min_app_version"] == "1.0.2"
    assert data["photo_upload"] is False  # 1.0.0 的 App 读这一项, 要一直在
    f = data["features"]
    assert f["photo_upload"] is False and f["share_links"] is True and f["locale_switch"] is True
    assert f["more_ways"] is False  # 显式关掉的, 开发环境也关
    assert f["phone_sign_in"] is True  # 测试里是开发环境的假短信


async def test_dev_only_features_default_by_environment(client, monkeypatch):
    s = get_settings()
    monkeypatch.setattr(s, "mcp_enabled", None)
    monkeypatch.setattr(s, "environment", "production")
    assert (await client.get("/app/config")).json()["data"]["features"]["mcp"] is False


@pytest.mark.parametrize("bad", ["v1.2", "1.2-beta", "1..2", ""])
def test_bad_version_refused_at_startup(bad):
    with pytest.raises(ValueError):
        Settings(min_app_version=bad)
