"""Day3 上线相关: 服务间密钥, 就绪检查."""

from app.core.config import get_settings
from tests.conftest import ALICE, as_user


async def test_internal_key_not_required_when_unset(client):
    """本地开发不配密钥, 行为和 Day 2 一样."""
    r = await client.get("/knowledge-bases", headers=as_user(ALICE))
    assert r.status_code == 200


async def test_internal_key_enforced_when_set(client, monkeypatch):
    monkeypatch.setattr(get_settings(), "internal_api_key", "s3cret")

    # 只带 X-User-Id (攻击者直接 curl 公网地址的样子) → 401
    assert (await client.get("/knowledge-bases", headers=as_user(ALICE))).status_code == 401
    wrong = {**as_user(ALICE), "X-Internal-Key": "guess"}
    assert (await client.get("/knowledge-bases", headers=wrong)).status_code == 401
    right = {**as_user(ALICE), "X-Internal-Key": "s3cret"}
    assert (await client.get("/knowledge-bases", headers=right)).status_code == 200
    # 文档接口同样受保护
    assert (await client.get("/documents/x", headers=as_user(ALICE))).status_code == 401


async def test_health_endpoints_need_no_key(client, monkeypatch):
    """平台的健康检查不会带密钥, 两个健康检查都必须放行."""
    monkeypatch.setattr(get_settings(), "internal_api_key", "s3cret")
    assert (await client.get("/health")).status_code == 200
    r = await client.get("/health/ready")
    assert r.status_code == 200
    assert r.json() == {"status": "ok"}


def test_production_refuses_to_start_without_internal_key(monkeypatch):
    """配置默认按线上处理: 不是开发环境又没配服务间密钥, 启动就失败, 而不是带着漏洞上线."""
    import pytest
    from app.core.config import Settings
    from pydantic import ValidationError

    monkeypatch.delenv("ASKFOLIO_ENVIRONMENT")
    monkeypatch.delenv("ASKFOLIO_INTERNAL_API_KEY", raising=False)
    with pytest.raises(ValidationError, match="INTERNAL_API_KEY"):
        Settings()

    monkeypatch.setenv("ASKFOLIO_INTERNAL_API_KEY", "s3cret")
    monkeypatch.setenv("ASKFOLIO_EMBEDDING_API_KEY", "embed-key")
    assert Settings().environment == "production"


def test_production_refuses_to_start_without_embedding_key(monkeypatch):
    """不是开发环境又没有 embedding 的 key: 启动就失败. 否则文档显示 ready, 却永远检索不到."""
    import pytest
    from app.core.config import Settings
    from pydantic import ValidationError

    monkeypatch.delenv("ASKFOLIO_ENVIRONMENT")
    monkeypatch.setenv("ASKFOLIO_INTERNAL_API_KEY", "s3cret")
    # 平台 LLM 换成另一家, 就不会借用它的 key; 也不单独配 embedding 的 key
    monkeypatch.setenv("ASKFOLIO_LLM_PROVIDER", "anthropic")
    monkeypatch.setenv("ASKFOLIO_EMBEDDING_PROVIDER", "gemini")
    monkeypatch.delenv("ASKFOLIO_EMBEDDING_API_KEY", raising=False)
    with pytest.raises(ValidationError, match="embedding key"):
        Settings(_env_file=None)

    monkeypatch.setenv("ASKFOLIO_EMBEDDING_API_KEY", "embed-key")
    assert Settings(_env_file=None).embedding_key is not None


def test_unsupported_embedding_provider_fails_at_startup(monkeypatch):
    """embedding 服务商拼错或不支持 (Claude 没有 embedding 接口): 启动时就报错, 不要悄悄检索不到."""
    import pytest
    from app.core.config import Settings
    from pydantic import ValidationError

    for provider in ("gemni", "anthropic"):
        monkeypatch.setenv("ASKFOLIO_EMBEDDING_PROVIDER", provider)
        with pytest.raises(ValidationError, match="embedding provider"):
            Settings()
