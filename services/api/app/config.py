"""配置。所有可变项从环境变量来，代码里不出现任何密钥或连接串。

pydantic-settings 的价值：环境变量也是「外部输入」，和 HTTP 请求一样需要校验。
启动时就校验，比运行到一半才发现 MONGO_URL 拼错了要好。
"""

from functools import lru_cache

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_prefix="ASKFOLIO_")

    mongo_url: str = "mongodb://localhost:27017"
    db_name: str = "askfolio"
    cors_origins: list[str] = ["http://localhost:3001", "http://127.0.0.1:3001"]

    # 线上的硬上限是 Vercel 函数的请求体 4.5 MB：本地也用同一个值，本地能传的文件线上也能传。
    # 前端的说明文字在 apps/web/src/features/documents/upload-rules.ts，两边一起改
    max_upload_bytes: int = 4_000_000
    # 测试里关掉后台 worker，改为手动调 run_once 推进状态机
    worker_enabled: bool = True
    job_lease_seconds: int = 60
    # 软删除的保留期：删除后数据先留着，满这么多天由 MongoDB 的 TTL 索引自动清掉
    soft_delete_retention_days: int = 30
    worker_poll_seconds: float = 1.0

    # 服务间密钥：设置后，业务接口只接受带正确 X-Internal-Key 的请求（即只信任 Next.js 服务端）。
    # 本地不设 = 不检查；线上必须设，否则任何人都能伪造 X-User-Id 读别人的数据。
    internal_api_key: str | None = None
    # 不设就不上报，本地和测试里 Sentry 是关的
    sentry_dsn: str | None = None
    environment: str = "development"

    # LLM 网关（Day 4）。不设 key = 问答接口返回 503，其余功能照常可用。
    # SecretStr：打印 settings 或进错误日志时显示 '**********'，不会把 key 漏出去。
    anthropic_api_key: SecretStr | None = None
    llm_model: str = "claude-sonnet-5-5"
    # 单次回答的输出上限。设太低会把回答截断在半句话上；成本主要靠下面的 effort 控制。
    llm_max_tokens: int = 16000
    # 流式请求里，这是「两个数据块之间最多等多久」，不是整个回答的总时长
    llm_timeout_seconds: float = 60.0


@lru_cache
def get_settings() -> Settings:
    """缓存一份，避免每个请求都重读环境变量。"""
    return Settings()
