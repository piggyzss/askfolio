"""第 6 层：外部依赖（LLM）。

业务代码从这里拿 get_llm 和类型；具体用哪家模型只有 get_llm 知道。
"""

from functools import lru_cache

from app.config import get_settings
from app.errors import LLMNotConfiguredError
from app.llm.gateway import LLMGateway
from app.llm.types import ChatMessage, Completion, StreamEvent, TextDelta

__all__ = ["ChatMessage", "Completion", "LLMGateway", "StreamEvent", "TextDelta", "get_llm"]


@lru_cache
def _build_claude(api_key: str, model: str, max_tokens: int, timeout: float) -> LLMGateway:
    # 延迟 import：没配 key 的环境（比如测试）根本不加载 SDK
    from app.llm.claude import ClaudeGateway

    # 缓存一个实例：SDK 客户端内部有连接池，每个请求新建一个会反复握手 TLS
    return ClaudeGateway(
        api_key=api_key, model=model, max_tokens=max_tokens, timeout_seconds=timeout
    )


def get_llm() -> LLMGateway:
    """FastAPI 依赖。测试里用 app.dependency_overrides[get_llm] 换成假实现。"""
    s = get_settings()
    if s.anthropic_api_key is None:
        raise LLMNotConfiguredError("Q&A is not configured on this server: no LLM API key")
    return _build_claude(
        s.anthropic_api_key.get_secret_value(),
        s.llm_model,
        s.llm_max_tokens,
        s.llm_timeout_seconds,
    )
