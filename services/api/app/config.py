"""配置。所有可变项从环境变量来，代码里不出现任何密钥或连接串。

pydantic-settings 的价值：环境变量也是「外部输入」，和 HTTP 请求一样需要校验。
启动时就校验，比运行到一半才发现 MONGO_URL 拼错了要好。
"""

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_prefix="ATLAS_")

    mongo_url: str = "mongodb://localhost:27017"
    db_name: str = "atlas"
    cors_origins: list[str] = ["http://localhost:3001", "http://127.0.0.1:3001"]

    max_upload_bytes: int = 5 * 1024 * 1024
    # 测试里关掉后台 worker，改为手动调 run_once 推进状态机
    worker_enabled: bool = True
    job_lease_seconds: int = 60
    worker_poll_seconds: float = 1.0


@lru_cache
def get_settings() -> Settings:
    """缓存一份，避免每个请求都重读环境变量。"""
    return Settings()
