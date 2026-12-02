"""额度和上限的统一提示 (docs/ideas/platform/quota-notice.md): 超额的错误都带同一个形状的 details.quota,
拍照和网页导入能先查「今天还剩多少」, 「升级 Pro」按钮由后端开关决定."""

from datetime import UTC, datetime, timedelta

from app.core.config import get_settings
from app.core.errors import ErrorCode, quota_details
from tests.conftest import ALICE, as_user, make_kb


def test_quota_details_keeps_the_old_fields():
    reset = datetime(2026, 12, 2, tzinfo=UTC)
    d = quota_details("ask", limit=6, used=6, resets_at=reset, app_limit=None)
    assert d["quota"] == {
        "kind": "ask",
        "limit": 6,
        "used": 6,
        "resets_at": "2026-12-02T00:00:00+00:00",
    }
    # 旧版 App 读顶层的 limit / resets_at, 照旧在
    assert d["limit"] == 6 and d["resets_at"] == "2026-12-02T00:00:00+00:00"
    # 不按天的上限没有 resets_at
    assert "resets_at" not in quota_details("access_tokens", limit=10, used=10)


async def test_import_quotas_start_full_and_count_web_imports(client, db):
    s = get_settings()
    r = await client.get("/import-quotas", headers=as_user(ALICE))
    assert r.status_code == 200
    data = r.json()["data"]
    assert (
        data["photo_pages"]["limit"] == s.photo_pages_per_day and data["photo_pages"]["used"] == 0
    )
    assert data["web_imports"] == {**data["web_imports"], "limit": s.web_imports_per_day, "used": 0}

    # 网页导入用的计数器扣了两次 → 显示用了 2 个
    now = datetime.now(UTC)
    key = f"web_import:{ALICE}:{now.date().isoformat()}"
    await db["quota"].insert_one({"_id": key, "count": 2, "expires_at": now + timedelta(days=2)})
    data = (await client.get("/import-quotas", headers=as_user(ALICE))).json()["data"]
    assert data["web_imports"]["used"] == 2
    tomorrow = (now.date() + timedelta(days=1)).isoformat()
    assert data["web_imports"]["resets_at"].startswith(tomorrow)


async def test_web_import_daily_limit_has_the_quota(client, monkeypatch):
    monkeypatch.setattr(get_settings(), "web_imports_per_day", 0)
    kb_id = await make_kb(client)
    r = await client.post(
        f"/knowledge-bases/{kb_id}/documents/web",
        json={"url": "https://example.com/"},
        headers=as_user(ALICE),
    )
    assert r.json()["code"] == ErrorCode.WEB_PAGE_NOT_IMPORTABLE
    details = r.json()["details"]
    assert details["reason"] == "daily_limit"  # 旧版 App 读这个
    assert details["quota"]["kind"] == "web_imports" and details["quota"]["limit"] == 0


async def test_access_token_limit_has_the_quota(client, db, monkeypatch):
    from app.modules.auth.services import access_tokens

    # 生成令牌只给 App 用户 (连接 AI 工具随 App 提供): Alice 在 App 里登录过
    await db["users"].insert_one({"_id": ALICE, "app_since": datetime.now(UTC)})
    monkeypatch.setattr(access_tokens, "MAX_PER_USER", 1)
    r1 = await client.post("/me/access-tokens", json={"name": "a"}, headers=as_user(ALICE))
    assert r1.status_code in (200, 201)
    r = await client.post("/me/access-tokens", json={"name": "b"}, headers=as_user(ALICE))
    assert r.json()["code"] == ErrorCode.ACCESS_TOKEN_LIMIT
    assert r.json()["details"]["quota"] == {
        "kind": "access_tokens",
        "limit": 1,
        "used": 1,
        "resets_at": None,
    }


async def test_upgrade_offer_is_off_until_subscriptions_ship(client, monkeypatch):
    r = await client.get("/app/config")
    assert r.json()["data"]["features"]["upgrade_offer"] is False
    monkeypatch.setattr(get_settings(), "upgrade_offer_enabled", True)
    assert (await client.get("/app/config")).json()["data"]["features"]["upgrade_offer"] is True
