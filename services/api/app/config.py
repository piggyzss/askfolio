"""配置. 所有可变项从环境变量来, 代码里不出现任何密钥或连接串.

pydantic-settings 的价值: 环境变量也是 "外部输入", 和 HTTP 请求一样需要校验.
启动时就校验, 比运行到一半才发现 MONGO_URL 拼错了要好.
"""

from functools import lru_cache
from typing import TYPE_CHECKING, Literal, cast

from pydantic import SecretStr, field_validator, model_validator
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

    # 运行环境. 默认按线上处理 (fail closed): 少配一个变量时, 宁可启动失败, 也不要悄悄变得不安全.
    # 本地开发在 .env 里写 ASKFOLIO_ENVIRONMENT=development, 才会放开下面两处开发用的便利:
    #   - 不设 internal_api_key 时不检查服务间密钥
    #   - 不设 credentials_key 时用固定的开发密钥加密用户的 key (app/crypto.py)
    environment: str = "production"
    # 服务间密钥: 业务接口只接受带正确 X-Internal-Key 的请求 (即只信任 Next.js 服务端).
    # 开发环境可以不设 (= 不检查); 其他环境必须设, 否则启动失败 (见 _secure_outside_development):
    # 不设的话, 任何人都能伪造 X-User-Id 冒充任何用户.
    internal_api_key: str | None = None
    # 不设就不上报, 本地和测试里 Sentry 是关的
    sentry_dsn: str | None = None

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

    # - 检索 (Day 6) -
    # embedding: 把文字变成向量, 用来按意思找相近的块. 和回答问题的模型分开, 由平台固定:
    # 存进库里的向量和提问时算的向量必须出自同一个模型, 换模型 = 所有文档重新嵌入一遍.
    # 只支持 OpenAI 兼容接口的服务商 (Claude 没有 embedding 接口).
    embedding_provider: str = "gemini"
    embedding_model: str = "gemini-embedding-001"
    # 向量维数. 越大越细, 存储和计算也越贵; 768 对几十份文档的知识库足够
    embedding_dimensions: int = 768
    # 不设: 服务商和平台的 LLM 是同一家时, 直接用平台的 key (见 embedding_key)
    embedding_api_key: SecretStr | None = None
    # 向量检索在哪做:
    #   local  把这个知识库的向量读出来在 Python 里算 (本地的普通 MongoDB 不支持向量检索)
    #   atlas  MongoDB Atlas 的 $vectorSearch (线上)
    # 两种结果一样, 只是计算放在哪
    vector_search: Literal["local", "atlas"] = "local"
    # 每次提问先召回多少个子块, 再由 composer 组装成上下文
    # 三个检索参数都用评测集校准过 (eval/, 结果在 eval/report.md;
    # 换 embedding 模型或改切分后要重跑):
    #   uv run python -m eval.run [--answers]
    # 每次提问先召回多少个子块. 评测: 答案在前 5 个里的比例已经是 100%, 8 给更大的知识库留余量
    retrieval_top_k: int = 8
    # 相似度低于这个的子块不要: 和问题关系太远, 塞进上下文只会误导模型 (拒答的第一道关).
    # 评测: 有答案的问题最高分 0.63-0.83, 没答案的 0.46-0.62;
    # 0.60 和 0.62 并列最好 (判断准确率 97%).
    # 两边离得很近, 只有 33 个问题, 不为一两个点挪阈值; 第二道关 (提示词) 拒答率 100%
    retrieval_min_score: float = 0.60
    # 上下文最多多少 token (父块按这个预算挑; 一个父块约 1500-2000 token).
    # 评测: 答案进上下文的比例 3000 → 74%, 5000 → 89%, 8000 → 96%, 12000 → 96%
    context_max_tokens: int = 8000


    @field_validator("llm_provider")
    @classmethod
    def _known_provider(cls, value: str) -> str:
        """启动时就检查服务商拼对了没有, 而不是等第一次提问才报 KeyError."""
        # 在函数里 import: app.llm 包本身要读配置, 放在文件顶部会互相导入
        from app.llm.providers import PROVIDERS

        if value not in PROVIDERS:
            raise ValueError(f"unknown LLM provider {value!r}, choose one of {sorted(PROVIDERS)}")
        return value

    @field_validator("embedding_provider")
    @classmethod
    def _embedding_provider_supported(cls, value: str) -> str:
        """embedding 只支持 OpenAI 兼容协议的服务商. 拼错了不报错的话, 文档照样 ready,
        但永远检索不到任何内容 - 这种 "不报错的失效" 最难查, 所以启动时就拦下."""
        from app.llm.providers import PROVIDERS

        provider = PROVIDERS.get(cast("ProviderId", value))
        if provider is None or provider.protocol != "openai":
            supported = sorted(k for k, p in PROVIDERS.items() if p.protocol == "openai")
            raise ValueError(f"unsupported embedding provider {value!r}, choose one of {supported}")
        return value

    @model_validator(mode="after")
    def _secure_outside_development(self) -> "Settings":
        """开发环境以外必须配服务间密钥. 不配就拒绝启动, 而不是带着漏洞上线."""
        if self.environment != "development" and not self.internal_api_key:
            raise ValueError(
                "ASKFOLIO_INTERNAL_API_KEY is required outside development "
                "(set ASKFOLIO_ENVIRONMENT=development for local runs)"
            )
        return self

    @property
    def platform_provider(self) -> "ProviderId":
        """llm_provider 的精确类型.

        启动时 _known_provider 已经校验过它在目录里, 这里只是告诉类型检查器.
        """
        return cast("ProviderId", self.llm_provider)

    @property
    def embedding_key(self) -> SecretStr | None:
        """embedding 用的 key: 单独配了就用它, 否则和平台 LLM 同一家时借用平台的 key."""
        if self.embedding_api_key is not None:
            return self.embedding_api_key
        return self.platform_llm_key if self.embedding_provider == self.llm_provider else None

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
