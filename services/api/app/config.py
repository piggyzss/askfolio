"""配置. 所有可变项从环境变量来, 代码里不出现任何密钥或连接串.

pydantic-settings 的价值: 环境变量也是 "外部输入", 和 HTTP 请求一样需要校验.
启动时就校验, 比运行到一半才发现 MONGO_URL 拼错了要好.
"""

from functools import lru_cache
from typing import TYPE_CHECKING, cast

from pydantic import SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

if TYPE_CHECKING:
    from app.llm.providers import ProviderId


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_prefix="ASKFOLIO_")

    mongo_url: str = "mongodb://localhost:27017"
    db_name: str = "askfolio"
    cors_origins: list[str] = ["http://localhost:3001", "http://127.0.0.1:3001"]

    # 线上的硬上限是 Vercel 函数的请求体 4.5 MB: 本地也用同一个值, 本地能传的文件线上也能传.
    # 前端的说明文字在 apps/web/src/features/documents/upload-rules.ts, 两边一起改
    max_upload_bytes: int = 4_000_000
    # 测试里关掉后台 worker, 改为手动调 run_once 推进状态机
    worker_enabled: bool = True
    job_lease_seconds: int = 60
    # 软删除的保留期: 删除后数据先留着, 满这么多天由 MongoDB 的 TTL 索引自动清掉
    soft_delete_retention_days: int = 30
    worker_poll_seconds: float = 1.0

    # 服务间密钥: 设置后, 业务接口只接受带正确 X-Internal-Key 的请求 (即只信任 Next.js 服务端).
    # 本地不设 = 不检查; 线上必须设, 否则任何人都能伪造 X-User-Id 读别人的数据.
    internal_api_key: str | None = None
    # 不设就不上报, 本地和测试里 Sentry 是关的
    sentry_dsn: str | None = None
    environment: str = "development"

    # 平台的 LLM (Day 4), 用来回答免费额度内的问题. 服务商从 app/llm/providers.py 的目录里选
    # (anthropic / openai / gemini / deepseek / qwen / openrouter).
    # 换平台模型只改这三个环境变量, 不改代码.
    # 不设 key = 没有免费额度: 自己填了 key 的用户照常能问, 其他人提问返回 503.
    # SecretStr: 打印 settings 或进错误日志时显示 '**********', 不会把 key 漏出去.
    llm_provider: str = "anthropic"
    llm_api_key: SecretStr | None = None
    llm_model: str = "claude-sonnet-5-5"
    # 旧的变量名, 兼容已经部署的环境: 平台是 anthropic, 又没设 llm_api_key 时才用它
    anthropic_api_key: SecretStr | None = None
    # 单次回答的输出上限. 设太低会把回答截断在半句话上; 成本主要靠下面的 effort 控制.
    llm_max_tokens: int = 16000
    # 流式请求里, 这是 "两个数据块之间最多等多久", 不是整个回答的总时长
    llm_timeout_seconds: float = 60.0

    # - 用户自带模型 (BYOK) 和平台免费额度 -
    # 加密用户 API key 的主密钥 (Fernet 格式). 生成:
    #   uv run python -c \
    #     "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
    # 不设: 本地开发用一把固定的开发密钥 (见 app/crypto.py); 线上不设则不允许保存 key (503).
    # 换掉这把密钥 = 之前存的 key 全部解不开, 用户需要重新填.
    credentials_key: SecretStr | None = None
    # 每个用户每天能用平台的 key 回答几次 (UTC 零点重置)
    free_turns_per_day: int = 6
    # 全平台每天最多用平台的 key 回答几次: 防止用户数涨上来之后账单失控. None = 不限
    platform_daily_turn_cap: int | None = 500
    # 免费回答最长多少 token: 用户在设置页调大 "回答长度" 时, 平台的 key 最多给到这么多,
    # 防止有人把平台额度一次用得太猛. 用户自己的 key 不受这个限制
    free_max_output_tokens: int = 4000


    @field_validator("llm_provider")
    @classmethod
    def _known_provider(cls, value: str) -> str:
        """启动时就检查服务商拼对了没有, 而不是等第一次提问才报 KeyError."""
        # 在函数里 import: app.llm 包本身要读配置, 放在文件顶部会互相导入
        from app.llm.providers import PROVIDERS

        if value not in PROVIDERS:
            raise ValueError(f"unknown LLM provider {value!r}, choose one of {sorted(PROVIDERS)}")
        return value

    @property
    def platform_provider(self) -> "ProviderId":
        """llm_provider 的精确类型.

        启动时 _known_provider 已经校验过它在目录里, 这里只是告诉类型检查器.
        """
        return cast("ProviderId", self.llm_provider)

    @property
    def platform_llm_key(self) -> SecretStr | None:
        """平台实际用的 key: 优先 llm_api_key, 平台是 anthropic 时兼容旧的 anthropic_api_key."""
        if self.llm_api_key is not None:
            return self.llm_api_key
        return self.anthropic_api_key if self.llm_provider == "anthropic" else None


@lru_cache
def get_settings() -> Settings:
    """缓存一份, 避免每个请求都重读环境变量."""
    return Settings()
