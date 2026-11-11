"""模型服务商目录: 用户能选哪几家, 每家怎么连.

加一家服务商 = 在 PROVIDERS 里加一行, 不用写代码 - 只要它说下面两种协议之一:
  anthropic  Claude 自己的 Messages API (app/llm/chat/anthropic.py)
  openai     OpenAI 的 Chat Completions 格式 (app/llm/chat/openai.py).
             这已经是事实标准: OpenAI, Gemini, DeepSeek, 通义千问, OpenRouter 都提供兼容地址,
             区别只是 base_url 和模型名

base_url 写死在这里, 不让用户填: 用户填的地址由我们的服务器去请求,
可以被用来探测内网 (SSRF). 需要别的模型的用户可以用 OpenRouter, 一个 key 覆盖几百个模型.

models 只是给用户的 "建议" (前端做成下拉提示), 用户也可以手填别的模型名 -
各家的模型更新很快, 这份列表不可能永远最新; 填错了在保存时的验证请求里就会被拒.
"""

from dataclasses import dataclass
from typing import Literal

Protocol = Literal["anthropic", "openai"]
# 服务商 id. PROVIDERS 的键必须和它一一对应 - 由 tests/test_llm_settings.py 检查, 漏改一处测试就失败
ProviderId = Literal["anthropic", "openai", "gemini", "deepseek", "qwen", "openrouter"]
# OpenAI 兼容接口里 "回答最长多少 token" 的参数名: OpenAI 的新模型只认 max_completion_tokens,
# 其他家的兼容接口认 max_tokens. 传错名字直接 400
MaxTokensParam = Literal["max_tokens", "max_completion_tokens"]


@dataclass(frozen=True)
class Provider:
    id: ProviderId
    name: str
    protocol: Protocol
    # None = 用 SDK 的默认地址 (Anthropic, OpenAI 官方)
    base_url: str | None
    models: tuple[str, ...]
    # 去哪里创建 key: 设置页上 "Get a key" 的链接
    key_url: str
    max_tokens_param: MaxTokensParam = "max_tokens"


PROVIDERS: dict[ProviderId, Provider] = {
    p.id: p
    for p in [
        Provider(
            id="anthropic",
            name="Anthropic Claude",
            protocol="anthropic",
            base_url=None,
            models=("claude-sonnet-5-5", "claude-opus-5-5", "claude-haiku-5-5"),
            key_url="https://console.anthropic.com/settings/keys",
        ),
        Provider(
            id="openai",
            name="OpenAI",
            protocol="openai",
            base_url=None,
            models=("gpt-5", "gpt-5-mini"),
            key_url="https://platform.openai.com/api-keys",
            max_tokens_param="max_completion_tokens",
        ),
        Provider(
            id="gemini",
            name="Google Gemini",
            protocol="openai",
            base_url="https://generativelanguage.googleapis.com/v1beta/openai/",
            # 2026-11 实测: 2.5 Flash 已不对新用户开放; 完整的 Flash 新版本在免费层经常 503 或超时,
            # Lite 系列又快又稳. 可用的模型以 GET /v1beta/models 为准
            models=("gemini-3.5-flash-lite", "gemini-3.6-flash", "gemini-2.5-pro"),
            key_url="https://aistudio.google.com/apikey",
        ),
        Provider(
            id="deepseek",
            name="DeepSeek",
            protocol="openai",
            base_url="https://api.deepseek.com",
            models=("deepseek-chat", "deepseek-reasoner"),
            key_url="https://platform.deepseek.com/api_keys",
        ),
        Provider(
            id="qwen",
            name="Qwen (Alibaba Cloud)",
            protocol="openai",
            base_url="https://dashscope.aliyuncs.com/compatible-mode/v1",
            models=("qwen-plus", "qwen-max", "qwen-turbo"),
            key_url="https://bailian.console.aliyun.com/",
        ),
        Provider(
            id="openrouter",
            name="OpenRouter",
            protocol="openai",
            base_url="https://openrouter.ai/api/v1",
            models=("anthropic/claude-sonnet-4.5", "openai/gpt-5", "google/gemini-2.5-pro"),
            key_url="https://openrouter.ai/keys",
        ),
    ]
}

# OpenAI 的推理模型 (o 系列, GPT-5 及以后) 不接受 temperature: 设成多少都 400, 只能不传.
# 名字带 chat 的 (gpt-5-chat-latest) 不是推理模型, 照常收
_NO_TEMPERATURE_PREFIXES = ("o1", "o3", "o4", "gpt-5", "gpt-6")


def supports_temperature(provider_id: ProviderId, model: str) -> bool:
    """这个模型会不会收到用户设的 temperature. 不收时网关不传, 设置页提示 "这个模型不用它".

    只能按模型名判断: 模型名可以手填. OpenRouter 的模型名带 "openai/" 这样的前缀, 先去掉.
    """
    if PROVIDERS[provider_id].protocol == "anthropic":
        return False  # 理由见 chat/anthropic.py
    name = model.rsplit("/", 1)[-1]
    return "chat" in name or not name.startswith(_NO_TEMPERATURE_PREFIXES)
