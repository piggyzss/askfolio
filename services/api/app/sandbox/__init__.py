"""沙箱: 运行不可信的代码. 选哪种实现见 get_runner (base.py 有说明)."""

from app.core.config import get_settings
from app.core.errors import SandboxUnavailableError
from app.sandbox.base import CodeRunner, RunResult

__all__ = ["CodeRunner", "RunResult", "get_runner"]


def get_runner() -> CodeRunner:
    """按配置选实现 (FastAPI 依赖, 测试里可以换掉).

    ASKFOLIO_SANDBOX=e2b    E2B (要 ASKFOLIO_E2B_API_KEY)
    ASKFOLIO_SANDBOX=local  本机子进程: 不安全, **只在开发环境能用** (其他环境这里直接拒绝)
    ASKFOLIO_SANDBOX=off    不能运行代码 (编程题不可用)
    """
    s = get_settings()
    if s.sandbox == "e2b" and s.e2b_api_key is not None:
        from app.sandbox.e2b import E2BRunner

        return E2BRunner(s.e2b_api_key.get_secret_value())
    if s.sandbox == "local" and s.environment == "development":
        from app.sandbox.local import LocalRunner

        return LocalRunner()
    raise SandboxUnavailableError("running code is not available on this server")
