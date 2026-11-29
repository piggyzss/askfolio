"""第 6 层: 外部模型. 所有外部模型服务都关在这一层, 只有这一层 import 模型 SDK.

    chat/          对话 (问答): LLMGateway 接口 + 每种协议一个实现
    embeddings.py  向量 (检索): Embedder 接口 + OpenAI 兼容实现, 返回的向量都已归一化
    rerank         Day 8 加, 和上面两个并列
    providers.py   服务商目录, 对话和向量共用

包名叫 llm 是宽泛的说法: embedding, rerank 模型不是大语言模型, 但都是 "外部模型服务", 放在同一层.

业务代码从这里拿对话网关和类型; 具体用哪家, 哪个协议只有这个文件知道.

两种 key:
  平台的 key (get_llm)    配置在环境变量里, 服务商和模型由平台定 (llm_provider / llm_model),
                          用来回答免费额度内的问题
  用户自己的 key (build_gateway) 用户在设置页填的, 服务商和模型由用户选
"""

from collections.abc import Callable
from functools import lru_cache

from app.core.config import get_settings
from app.llm import gate
from app.llm.chat import LLMGateway
from app.llm.gate import GatedGateway
from app.llm.providers import PROVIDERS, Provider, ProviderId, supports_temperature
from app.llm.timing import timed
from app.llm.types import (
    DEFAULT_OPTIONS,
    AgentMessage,
    AssistantTurn,
    ChatMessage,
    Completion,
    GenerationOptions,
    Step,
    StreamEvent,
    TextDelta,
    ToolCall,
    ToolResult,
    ToolResults,
    ToolSchema,
    ToolTurn,
)

__all__ = [
    "DEFAULT_OPTIONS",
    "PROVIDERS",
    "AgentMessage",
    "AssistantTurn",
    "ChatMessage",
    "Completion",
    "GenerationOptions",
    "GatewayFactory",
    "LLMGateway",
    "Provider",
    "Step",
    "StreamEvent",
    "TextDelta",
    "ToolCall",
    "ToolResult",
    "ToolResults",
    "ToolSchema",
    "ToolTurn",
    "build_gateway",
    "get_gateway_factory",
    "get_light_llm",
    "get_llm",
    "supports_temperature",
    "timed",
]

# 用户的网关: (服务商 id, 模型, key) → 网关
GatewayFactory = Callable[[ProviderId, str, str], LLMGateway]


# 缓存网关实例: SDK 客户端内部有连接池, 每个请求新建一个会反复握手 TLS.
# 用户的 key 也按 (服务商, 模型, key) 缓存; maxsize 限住内存, 不常用的会被挤掉
@lru_cache(maxsize=256)
def build_gateway(
    provider_id: ProviderId, model: str, api_key: str, tuned: bool = False
) -> LLMGateway:
    s = get_settings()
    provider = PROVIDERS[provider_id]
    # 延迟 import: 没用到某家时不加载它的 SDK
    if provider.protocol == "anthropic":
        from app.llm.chat.anthropic import AnthropicGateway

        return AnthropicGateway(
            api_key=api_key,
            model=model,
            max_tokens=s.llm_max_tokens,
            timeout_seconds=s.llm_timeout_seconds,
            tuned=tuned,
        )
    from app.llm.chat.openai import OpenAIGateway

    return OpenAIGateway(
        api_key=api_key,
        base_url=provider.base_url,
        model=model,
        timeout_seconds=s.llm_timeout_seconds,
        max_tokens_param=provider.max_tokens_param,
        send_temperature=supports_temperature(provider_id, model),
    )


def get_llm() -> LLMGateway | None:
    """平台的网关 (FastAPI 依赖). 没配平台 key 时是 None: 有自己 key 的用户照样能问.

    测试里用 app.dependency_overrides[get_llm] 换成假实现.
    """
    s = get_settings()
    if s.fake_llm_seconds is not None:  # 压测 (只在开发环境, 配置校验保证): 假模型, 照样过闸门
        from app.llm.fake import FakeGateway

        fake = FakeGateway(s.fake_llm_seconds)
        return GatedGateway(fake) if s.llm_gate_limit else fake
    key = s.llm_api_key
    if key is None:
        return None
    provider = s.platform_provider
    # tuned: effort, 拒答兜底这些调优参数只有 Claude 支持, 别家不加
    inner = build_gateway(provider, s.llm_model, key.get_secret_value(), provider == "anthropic")
    # 平台的 key 过全局闸门 (gate.py): 所有实例加起来同一时刻最多 llm_gate_limit 个请求.
    # 用户自己的 key (build_gateway) 不过: 花的是他自己的限速和钱
    return GatedGateway(inner) if s.llm_gate_limit else inner


def get_light_llm() -> LLMGateway | None:
    """平台便宜一档的模型 (config.llm_light_model): 入库时切节、出建议问题这类简单的后台活.
    没设就和 get_llm() 一样. 同样过全局闸门, 但是单独一个池 (llm_gate_light_limit)."""
    s = get_settings()
    key = s.llm_api_key
    if s.llm_light_model is None or key is None or s.fake_llm_seconds is not None:
        return get_llm()
    provider = s.platform_provider
    inner = build_gateway(provider, s.llm_light_model, key.get_secret_value(), provider == "anthropic")
    # 自己一个闸门池 (gate.py「按模型分池」): 入库高峰不占用户提问的名额
    return GatedGateway(inner, gate.LIGHT) if s.llm_gate_limit else inner


def get_gateway_factory() -> GatewayFactory:
    """用户网关的工厂 (FastAPI 依赖). 测试里换成返回假网关的函数, 不联网."""
    return build_gateway
