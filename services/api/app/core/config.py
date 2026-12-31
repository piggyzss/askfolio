"""配置. 所有可变项从环境变量来, 代码里不出现任何密钥或连接串.

pydantic-settings 的价值: 环境变量也是 "外部输入", 和 HTTP 请求一样需要校验.
启动时就校验, 比运行到一半才发现 MONGO_URL 拼错了要好.
"""

from functools import lru_cache
from typing import TYPE_CHECKING, Literal, cast

from pydantic import Field, SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

if TYPE_CHECKING:
    from app.llm.providers import ProviderId


# 开发环境的分享卡签名 (网页 apps/web/src/app/api/milestone-card/sign.ts 里同一个值); 线上必须另配
DEV_SHARE_CARD_SECRET = "askfolio-dev-share-card"

class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_prefix="ASKFOLIO_")

    mongo_url: str = "mongodb://localhost:27017"
    db_name: str = "askfolio"
    # 共享状态 (缓存 / 锁 / 信号量, app/core/kv/) 放在哪: 不设 = MongoDB 里带 TTL 的集合 (默认, 不多一个服务);
    # 设了 = Redis (例 redis://localhost:6380/0). 量大、要很快时再设 (docs/engineering/scale-checklist.md 阶段 3).
    # SecretStr: 托管 Redis 的地址里带密码
    redis_url: SecretStr | None = None
    cors_origins: list[str] = ["http://localhost:3001", "http://127.0.0.1:3001"]

    # 线上的硬上限是 Vercel 函数的请求体 4.5 MB: 本地也用同一个值, 本地能传的文件线上也能传.
    # 前端的说明文字在 apps/web/src/features/documents/utils/upload-rules.ts, 两边一起改
    max_upload_bytes: int = 4_000_000
    # 每人能存多少 (所有知识库加起来; 2026-11-30 定, docs/ideas/engineering/storage-limits.md).
    # 数据库的成本主要是向量 (每个子块一个, 要占内存), 所以按子块数限, 对用户换算成页:
    # 一页英文约 650 token, 子块最多 400 token, 平均一页约 2 个子块 (CHUNKS_PER_PAGE, 在 documents 服务里).
    # 超了只拦新上传, 已有的文档照常用. 0 = 不限
    max_documents_per_user: int = Field(default=30, ge=0)
    max_chunks_per_user: int = Field(default=3_000, ge=0)
    # 测试里关掉后台 worker, 改为手动调 run_once 推进状态机
    worker_enabled: bool = True
    job_lease_seconds: int = 60
    # 软删除的保留期: 删除后数据先留着, 满这么多天由 MongoDB 的 TTL 索引自动清掉
    soft_delete_retention_days: int = 30
    worker_poll_seconds: float = 1.0
    # 这个实例做什么 (同一个镜像, 用环境变量区分; docs/engineering/scale-checklist.md 阶段 2):
    #   all     接请求 + 跑后台 (文档处理、每日 Agent). 本地开发和只开一个实例时用这个
    #   api     只接请求. 可以开好几个, 前面的负载均衡轮流分请求
    #   worker  只跑后台 (也照常回 /health, 平台的健康检查要用). 上传高峰时多开几个, 不影响提问
    # 后台任务的队列在 MongoDB 里, 领任务带租约, 开几个 worker 都不会重复处理同一份文档
    role: Literal["all", "api", "worker"] = "all"

    # 运行环境. 默认按线上处理 (fail closed): 少配一个变量时, 宁可启动失败, 也不要悄悄变得不安全.
    # 本地开发在 .env 里写 ASKFOLIO_ENVIRONMENT=development, 才会放开下面两处开发用的便利:
    #   - 不设 internal_api_key 时不检查服务间密钥
    #   - 不设 credentials_key 时用固定的开发密钥加密用户的 key (app/core/crypto.py)
    environment: str = "production"
    # 故障演练 (app/core/faults.py): 让指定的步骤故意失败 / 变慢, 只许在开发环境设. 例: "grade=error,sms=account"
    faults: str = ""
    # 压测用的假模型 (app/llm/fake.py): 设了 (秒) 就把平台的模型换成它, 每次回答花这么多秒、不联网不花钱.
    # 只许在开发环境设 (和 faults 一样). 用法见 services/api/loadtest/README.md
    fake_llm_seconds: float | None = None
    # 服务间密钥: 业务接口只接受带正确 X-Internal-Key 的请求 (即只信任 Next.js 服务端).
    # 开发环境可以不设 (= 不检查); 其他环境必须设, 否则启动失败 (见 _secure_outside_development):
    # 不设的话, 任何人都能伪造 X-User-Id 冒充任何用户.
    internal_api_key: str | None = None
    # 不设就不上报, 本地和测试里 Sentry 是关的
    sentry_dsn: str | None = None

    # 学习: 用平台的模型时, 每人每天免费几轮 (和提问的免费额度分开; 开一轮时扣, 中途放弃也算).
    # 一轮要调好几次模型 (出 10 道题, 批改, 追问), 成本是一次提问的好几倍. 用自己 key 的不限
    learn_free_rounds_per_day: int = 3
    # 全平台每天最多多少轮 (成本兜底). 不设 = 不限
    platform_daily_learn_round_cap: int | None = None
    # 这些用户的学习用演示版出题批改 (app/modules/learn/graph/demo.py: 不调模型, 结果固定, 不扣额度).
    # 只在开发环境生效, 给 e2e 测试用户 (apps/web/e2e/helpers.ts 的 E2E_USER) 用
    learn_demo_users: list[str] = ["github:e2e-user"]

    # 手机号登录的短信: 阿里云 "号码认证服务 - 短信认证" (个人开发者不用申请签名和模板).
    #   fake    不发短信, 验证码固定是 000000 (打印在后端日志里). 只在开发环境生效:
    #           其他环境配 fake = 手机号登录关闭 (接口返回 503), 万能验证码不会被带上线
    #   aliyun  真的发. 要配下面四项; AccessKey 用只有短信认证权限的 RAM 子账号
    sms_provider: Literal["fake", "aliyun"] = "fake"
    aliyun_access_key_id: str | None = None
    aliyun_access_key_secret: SecretStr | None = None
    # 控制台 "赠送签名配置" 和 "赠送模板配置" 里的签名名称, 模板编号 (系统赠送的两者必须配套用)
    aliyun_sms_sign_name: str | None = None
    aliyun_sms_template_code: str | None = None
    # App Store 审核用的测试账号 (审核员收不到我们的短信): 这个号码不发短信, 填固定的验证码就能登录.
    # 两项一起配, 只对这一个号码生效, 其他号码照常走上面的短信服务.
    # 验证码是 6 位数字, 不要用 000000.
    # 例: ASKFOLIO_REVIEW_PHONE=13800000000  ASKFOLIO_REVIEW_CODE=<自己定的 6 位数>
    # 发验证码的上限 (都是 MongoDB 里的计数器, 多实例共享). 短信按条收费, 被脚本刷 (SMS pumping) 就是真金白银.
    # 同一个号码两次之间至少隔 60 秒, 由短信服务自己限制; 下面是在那之上的几道:
    sms_per_phone_per_day: int = 10
    # 按发起请求的 IP: 每小时 + 每天. IP 怎么取见 client_ip_hops
    sms_per_ip_per_hour: int = 10
    sms_per_ip_per_day: int = 30
    # 按号段 (手机号前 7 位, 对应一个地区的一段号码): 刷短信的脚本常按号段连续生成号码,
    # 每个号码只发一两条, 按号码限不住. 一段号码 1 万个, 正常一天不会有几十个人从同一段注册
    sms_per_prefix_per_day: int = 20
    # 全平台: 每小时 + 每天. 每小时的这道到了会报一条警告 (L0510), 多半是被刷了
    sms_per_hour: int = 100
    sms_per_day: int = 1000
    # 取客户端 IP 时信几层代理. 平台 (Railway) 的负载均衡把客户端地址追加在 X-Forwarded-For 的最后;
    # 前面的部分是客户端自己填的, 随便伪造. 所以从右往左数第 client_ip_hops 个才可信.
    # 0 = 不看这个头, 用连接的来源地址 (本地开发, 前面没有代理)
    client_ip_hops: int = 1

    # - 手机 App 的最低版本 (GET /app/config, 不用登录) -
    # 装在用户手机上的旧版 App 会一直在. 接口改了、旧版用不了的时候, 把这里设成新版的版本号 (例 "1.0.2"),
    # 比它旧的 App 一打开就整屏提示「请更新」并带去 App Store, 不会带着错继续用. 不设 = 不拦.
    # 只是兜底: 接口尽量只加不删, 让旧版照常能用, 这个开关很少需要动
    min_app_version: str | None = None

    review_phone: str | None = None
    review_code: SecretStr | None = None

    # - 手机 App 的令牌登录 (Day 15, 见 app/modules/auth/services/tokens.py) -
    # 手机 App 没有 Next.js 服务端, 直接调后端: 登录后后端发两个令牌, App 每次请求带上访问令牌.
    # 签访问令牌的密钥. 开发环境不设: 用固定的开发密钥; 其他环境不设 = 令牌登录关闭 (登录接口 503,
    # 带令牌的请求 401). 换掉它 = 所有访问令牌立刻失效 (刷新令牌存在库里, 不受影响, App 续一次就好)
    token_secret: SecretStr | None = None
    # 访问令牌多久过期. 它不查库就能验 (快), 代价是发出去就收不回: 有效期要短
    access_token_minutes: int = 15
    # 刷新令牌多久过期 (每续一次重新算): 一个月不打开 App 才要重新登录
    refresh_token_days: int = 30
    # "通过 Apple 登录" 认哪些 App: iOS 的 bundle id (Apple 签的身份令牌里 aud 就是它).
    # 空 = Apple 登录关闭 (503)
    apple_client_ids: list[str] = []

    # 平台的 LLM (Day 4), 用来回答免费额度内的问题. 服务商从 app/llm/providers.py 的目录里选
    # (anthropic / openai / gemini / deepseek / qwen / openrouter).
    # 换平台模型只改这三个环境变量, 不改代码.
    # 不设 key = 没有免费额度: 自己填了 key 的用户照常能问, 其他人提问返回 503.
    # SecretStr: 打印 settings 或进错误日志时显示 '**********', 不会把 key 漏出去.
    llm_provider: str = "anthropic"
    llm_api_key: SecretStr | None = None
    llm_model: str = "claude-sonnet-5-5"
    # 便宜一档的模型 (同一个服务商、同一个 key), 给「简单、没人在等」的活用: 入库时切节、出建议问题 (只看文档骨架).
    # 不设 = 和 llm_model 一样. 例: llm_model=gemini-3.6-flash 时设 gemini-3.5-flash-lite;
    # 换之前先跑评测 (eval/), 看建议问题的质量有没有掉
    llm_light_model: str | None = None
    # 单次回答的输出上限. 设太低会把回答截断在半句话上; 成本主要靠下面的 effort 控制.
    llm_max_tokens: int = 16000
    # 流式请求里, 这是 "两个数据块之间最多等多久", 不是整个回答的总时长
    llm_timeout_seconds: float = 60.0
    # 解析一个文件 (PDF / DOCX) 最多等多久.
    # 正常的大文件几秒到几十秒; 超过它多半是畸形文件卡住了解析库
    parse_timeout_seconds: float = 120.0
    # 解析出来的文字最多多少字 (docs/ideas/engineering/upload-storage.md 第四节). 真正的成本来自文字量, 不是文件大小:
    # 每个子块都要算向量 (免费层每分钟 100 段), 块越多检索越慢、越占数据库.
    # 30 万字约是一本 300 页的书; 超了在解析那一步失败, 说清楚原因 (拆成几份上传)
    max_document_chars: int = 300_000

    # - 拍照上传 (docs/ideas/rag/photo-upload.md) -
    # 总开关. None = 只在开发环境打开: 照片会整页发给 Gemini, 平台的 key 升级到付费层之前不上线
    # (免费层的数据会用于改进产品, 可能有人工审核). 升级后在线上配 ASKFOLIO_PHOTO_UPLOAD_ENABLED=true
    photo_upload_enabled: bool | None = None
    # 识别照片的模型: 固定用平台的 Gemini (和 embedding 一样由平台定; 用户自己的服务商可能不支持图片)
    photo_model: str = "gemini-3.5-flash-lite"
    # 一份照片文档最多几页 (一页一张照片)
    photo_max_pages: int = 30
    # 每个用户每天最多识别几页 (UTC 零点重置): 识别花的是平台的钱 (一页约 0.001 美元).
    # 单独计数, 不和问答共用额度 (扫一章就是十来页, 共用的话一次扫描就把当天的问答用光了).
    # 10 页够扫一小章, 一个人一天最多约 0.01 美元 (2026-11-27 从 100 降下来; 以后订阅 Pro 可以给更多, 见 docs/ideas/platform/pricing.md)
    photo_pages_per_day: int = 10
    # 识别好、还没确认放进知识库的照片留多久 (用户中途放弃了, 到期自动清掉)
    photo_draft_hours: int = 24

    # - 网页导入 (2026-11-27, docs/ideas/rag/web-docs-source.md, 代码在 app/rag/web/) -
    # 抓取时自报的身份 (User-Agent 里的网址): 网站看得到是谁在抓、去哪里了解. 只写网站地址, 不写个人信息
    web_fetch_info_url: str = "https://askfolio.net"
    # 一个网页最多下载多少字节 (HTML 本身, 不含图片); 抽出正文后还要过 max_document_chars
    web_fetch_max_bytes: int = 5_000_000
    # 取一个网页最多等多久 (包括跳转)
    web_fetch_timeout_seconds: float = 20.0
    # 只在开发环境有用: 本机代理软件的「假 IP」模式把外网域名解析成 198.18.x.x, 打开它才能在本机导入网页 / 建公共库.
    # 线上不生效 (见 web_fetch_trusts_fake_ip、app/rag/web/fetch.py)
    web_fetch_dev_fake_ip: bool = False
    # 每人每天最多导入几个网页 (UTC 零点重置): 防止有人拿我们的服务器当抓取代理去刷别的网站
    web_imports_per_day: int = 50

    # - 入库内容审核 (2026-11-27, 只拦违法内容, docs/ideas/platform/content-safety.md, 代码在 app/llm/moderation.py) -
    # OpenAI 审核接口的 key. 不设 = 不审核 (开发环境这样); 线上没设, 入库时会报警 (L0208)
    moderation_api_key: SecretStr | None = None
    moderation_model: str = "omni-moderation-latest"
    # 照片的清晰度下限 (缩到长边 1000 像素后, 拉普拉斯算子结果的方差): 低于它说「太糊了」, 不花钱识别.
    # 数值要拿评测照片校准 (services/api/eval/ocr/), 先取一个只拦住明显糊掉的照片的值
    photo_min_sharpness: float = 25.0

    # - 用户自带模型 (BYOK) 和平台免费额度 -
    # 加密用户 API key 的主密钥 (Fernet 格式). 生成:
    #   uv run python -c \
    #     "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
    # 不设: 本地开发用一把固定的开发密钥 (见 app/core/crypto.py); 线上不设则不允许保存 key (503).
    # 换掉这把密钥 = 之前存的 key 全部解不开, 用户需要重新填.
    credentials_key: SecretStr | None = None
    # 每个用户每天能用平台的 key 回答几次 (UTC 零点重置). 在手机 App 里登录过的人 (= 买过 App) 是 free_turns_per_day,
    # 只用网页 / 桌面端、没在 App 里登录过的是 free_turns_per_day_web (2026-11-27 定: 网页问答是纯成本, 留一个试用的口子,
    # 也给一个买 App 的理由). 两种人用同一个计数器: 网页上用了 3 次再去 App 登录, 当天还剩 3 次
    free_turns_per_day: int = 6
    free_turns_per_day_web: int = 3
    # 全平台每天最多用平台的 key 回答几次: 防止用户数涨上来之后账单失控. None = 不限
    platform_daily_turn_cap: int | None = 500
    # 平台模型的每日花费熔断 (docs/ideas/engineering/production-readiness.md 第三节): 所有人加起来,
    # 今天用平台的 key 花了多少 token (输入 + 输出, 问答、练习、出卷、后台小调用都算; 用户自己的 key 不算).
    # 到了这个数: 新的免费回答 / 练习 / 图谱生成暂停到 UTC 零点 (PLATFORM_BUDGET_EXHAUSTED),
    # 填了自己 key 的用户自动改用自己的 key, 不受影响. None = 不设熔断.
    # 默认 500 万 (2026-11-27 从 2000 万降下来): 线上的平台模型是 Gemini 3.5 Flash-Lite, 按问答 "输入远多于输出"
    # 的比例, 大约每天 1.5-3 美元封顶 (换成 Claude Sonnet 级别的模型要重新算, 同样的数约 20-25 美元).
    # 上线后看 scripts/llm_costs 和账单再调 (docs/ideas/platform/pricing.md)
    platform_daily_token_budget: int | None = 5_000_000
    # 花到预算的这个比例时先报一次警告 (L0402), 给人留出反应的时间
    platform_budget_warn_ratio: float = Field(default=0.8, gt=0, le=1)
    # 每人同时在出的回答最多几个 (问答的流式回答 + 开一轮练习 / 出卷 / 出编程题这类要等模型的请求).
    # 正常人一次只等一个; 防止脚本同时开几十个, 一个人占满模型的并发名额. 多个实例共享 (存在 MongoDB)
    max_concurrent_answers: int = 2
    # 一个名额最多占多久 (秒): 进程崩了来不及归还时, 到期自动作废. 要比最长的一次回答长
    # (首字最多等 30 秒, 之后两段之间最多 60 秒, 智能体最多 6 次工具调用), 5 分钟足够
    answer_slot_seconds: int = 300
    # 同样的输入 (模型、提示词、检索到的原文、问题一字不差) 多久之内直接复用上一次的回答, 不再调模型
    # (ask/services/answer_cache.py). 只对平台的 key. 0 = 不缓存
    answer_cache_seconds: int = Field(default=86_400, ge=0)
    # 知识点图谱的抽取 (每批原文调一次模型抽概念, knowledge_graph/service.py 的 remembering):
    # 同一批原文 (同一个模型、同样的提示词) 的结果留多久. 文档加了一份, 重建时没变的批直接用. 0 = 不缓存
    graph_extract_cache_seconds: int = Field(default=30 * 86_400, ge=0)
    # 全局模型闸门 (app/llm/gate.py): 所有实例加起来, 同一时刻最多几个平台模型请求. 按服务商的限速定:
    # Gemini 付费第一档每分钟约 1000+ 次请求, 一个回答 5-20 秒, 20 个并发远够不到; 主要防的是突发 (一下子几百个)
    # 把限速打满、所有人一起超时. 0 = 不设闸门
    llm_gate_limit: int = 20
    # 便宜一档的模型 (llm_light_model) 单独一个闸门: 服务商按模型分别限速, 两个模型共用名额的话,
    # 入库高峰 (便宜模型) 会把用户提问 (主模型) 挤在门外. 不设 = 和 llm_gate_limit 一样多
    llm_gate_light_limit: int | None = Field(default=None, ge=1)
    # 后台任务 (索引、每日 Agent、图谱) 最多占总名额的多少: 总给用户正在等的请求留着位置
    llm_gate_background_share: float = Field(default=0.5, gt=0, le=1)
    # 用户的请求在闸门口最多排几秒, 排不上就回「现在人多, 稍后再试」(快速失败, 不让所有人一起慢慢超时)
    llm_gate_wait_seconds: float = 8.0
    # 排不上时告诉前端几秒后再试 (响应头 Retry-After + details.retry_after): 网页和手机会自动重试一次
    llm_gate_retry_after_seconds: int = Field(default=4, ge=1, le=60)
    # 一个名额最多占多久 (进程崩了没还时到期作废). 和 answer_slot_seconds 一样要比最长的一次调用长
    llm_gate_slot_seconds: int = 300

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
    # Atlas 向量索引在内存里怎么存向量 (2026-11-30):
    #   scalar  每个数压成 1 字节 (int8), 内存约省到 1/4, 同样的集群能多撑约 4 倍的向量;
    #           原始向量还在磁盘上. 召回会有一点点变化 (评测见 docs/ideas/engineering/storage-limits.md)
    #   none    原样 (float32)
    # 改了以后, 下次启动时 ensure_indexes 会更新索引定义, Atlas 在后台重建, 重建期间旧索引照常服务
    vector_quantization: Literal["none", "scalar"] = "scalar"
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
    # 智能体式检索 (docs/ideas/agent/agentic-rag.md): 复杂的问题交给智能体自己多查几次.
    #   auto    先判断难度 (app/modules/ask/agent/route.py), 简单的走原来的快路
    #   off     全部走快路 (和以前一样)
    #   always  全部交给智能体 (调试、评测用)
    ask_agent: Literal["auto", "off", "always"] = "auto"

    # - 检索的质量 (Day 8): 每一项都用评测数据选 (49 题: 原题 33 + 难题 16), 结果见 eval/matrix.md -
    # 阈值作用在哪:
    #   chunk     每个子块单独比: 低于阈值的子块不要 (Day 6, 7 的做法)
    #   question  只看这个问题的最高分: 最高分都不到阈值 = 文档里没有, 什么都不送; 过了就不再逐块筛.
    #             混合检索, 重排都要用它: 被逐块筛掉的块, 后面的步骤就没机会把它排上来
    # 评测: 不开重排时两种的检索结果几乎一样, 但 question 每次多送约 1000 token (5290 → 6282,
    # 低分的块也进了上下文). 所以默认 chunk; 打开重排时改成 question (重排要靠它拿到候选:
    # Day 7 那道跨语言题的答案块只有 0.571, 就是 question + 重排救回来的)
    retrieval_min_score_scope: Literal["chunk", "question"] = "chunk"
    # 标识符放行: 问题里的错误码 / 配置名 / 函数名在知识库里原样出现时, 不看阈值, 向量候选全部放行.
    # 见 rag/keyword.identifiers, rag/ranking.passes_gate.
    # 评测: 救回 "5030301 和 5030302 有什么区别" (向量最高分 0.574); 不存在的编号照样拦住
    retrieval_exact_match: bool = True
    # 检索方式:
    #   vector  只用向量 (按意思找)
    #   hybrid  向量 + 关键词 (BM25, 按字面找), 两路排名用 RRF 融合
    # 评测: hybrid 没有净收益 - 这份语料里的专有名词题, 只用向量就已经排第 1;
    # RRF 反而把两道题挤出了上下文. 留着开关, 语料变了 (代码, 日志, 大量编号) 再评
    retrieval_mode: Literal["vector", "hybrid"] = "vector"
    # 每一路先取前多少个候选 (融合, 重排都在这些候选里做)
    retrieval_candidates: int = 20
    # 重排: none 不重排; llm 让平台的 LLM 打分; jina / cohere / voyage 专用的 rerank 接口 (要 key)
    # 评测: LLM 重排是唯一稳定有效的手段 (答案进上下文 95% → 100%, MRR 0.84 → 0.88),
    # 但每次提问首字晚约 2 秒, 还多调一次平台模型. 先不开: 等专用接口 (几百毫秒) 对比完再定
    rerank_provider: Literal["none", "llm", "jina", "cohere", "voyage"] = "none"
    # 不设: 用各家的默认模型 (见 app/llm/rerank.py 的 RERANK_APIS)
    rerank_model: str | None = None
    rerank_api_key: SecretStr | None = None
    # 重排在提问的路径上: 超时了就退回重排前的顺序, 不让用户等太久
    rerank_timeout_seconds: float = 10.0

    # - 切分 (Day 5, Day 8 用评测对比) -
    # 改了以后, 已经索引过的文档不会自动重切: 要重新索引才用上新参数.
    # 评测: 子块 600, 父块 1000 都更差; 子块 200 难题略好, 原题略差, 子块数翻倍
    # (只差一两道题, 算噪声).
    # 保持 2000 / 400
    chunk_parent_max_tokens: int = 2000
    chunk_child_max_tokens: int = 400
    # 合并时尊重标题 (app/rag/splitter.py 的 heading_break): 下一段是 Markdown 标题、当前块已经装了
    # 上限的这个比例以上, 就提前开新块. 0 = 关 (现在的行为). 想试就设 0.5 跑 eval.run 和 baseline 比
    # (docs/ideas/rag/retrieval-tuning.md 第 1 节). 还没评, 所以默认关
    # 每日后台 Agent (app/modules/agenda/): 每小时看一次, 给最近 7 天活跃、今天还没跑的人整理记忆、算到期、写提醒.
    # 调平台模型 (花钱), 默认关; 线上设 ASKFOLIO_DAILY_AGENT=true. 首页的「刷新」照样能用
    daily_agent: bool = False
    # 沙箱 (app/sandbox/): 运行用户写的代码 (编程题判分).
    #   local  本机子进程 + 资源上限: 不安全, 只在开发环境能用 (默认, 本地不用注册任何服务)
    #   e2b    E2B 的 Firecracker 微虚拟机 (线上用): 还要 ASKFOLIO_E2B_API_KEY
    #   off    不能运行代码, 编程题不可用
    sandbox: Literal["local", "e2b", "off"] = "local"
    # 链路追踪 (app/core/tracing.py): off / console / langfuse / otlp. 默认关
    tracing: Literal["off", "console", "langfuse", "otlp"] = "off"
    langfuse_public_key: str | None = None
    langfuse_secret_key: SecretStr | None = None
    langfuse_host: str = "https://cloud.langfuse.com"  # 美国区是 https://us.cloud.langfuse.com
    otlp_endpoint: str | None = None
    # Agent Metrics 独立开关: off / console / otlp. 默认关, 不因开启 Trace 而隐式发送指标
    metrics: Literal["off", "console", "otlp"] = "off"
    # 指标使用独立 OTLP endpoint (通常是 /v1/metrics), 不复用 Trace 的 /v1/traces 地址
    otlp_metrics_endpoint: str | None = None
    # 轨迹里记不记内容 (提示词、回答、用户的提问). 不设: 开发环境记, 其他环境不记 (用户的文档不发给第三方)
    trace_content: bool | None = None
    # 语言切换: 界面能不能切中文、回答语言能不能按用户设置固定 (中 / 英), 两件事一个开关. 先只上海外、界面只有英文:
    # 关着, 界面一律英文, 一律「用提问的语言回答」(app/modules/ask/services/prompt.py). 设置项和存的值都还在, 打开就恢复.
    # 网页和 App 的切换入口也看它 (GET /app/config 的 features.locale_switch)
    answer_language_choice: bool = False
    # 分享链接 (docs/ideas/account/share-link.md): 先关着 (2026-11-27 作者决定). 关着时:
    # 生成 / 查看 / 停止分享、拿链接加入都返回 SHARE_LINKS_UNAVAILABLE, 「分享给我的」是空列表,
    # 已经加入的读者也读不到 (和没加入一样 404). 库里的 share_token / readers 原样留着, 打开后照旧生效.
    # 网页和手机的入口跟着同一个开关 (GET /app/config 的 features.share_links), 只改这一处
    share_links_enabled: bool = False

    # - 界面上还没上线的功能 (2026-11-28 起所有界面开关都在后端, GET /app/config 的 features; 网页和 App 都按它显示) -
    # 「更多练法」里的知识点图谱、模拟卷、编程练习 (网页): None = 只在开发环境显示. 接口本身不受影响
    more_ways_enabled: bool | None = None
    # 设置页「连接」(Claude Code / Cursor 通过 MCP 查知识库): None = 只在开发环境显示
    mcp_enabled: bool | None = None
    # MCP 的限流 (2026-12-01, docs/ideas/agent/mcp.md 九.1): 只数真正的工具调用, 握手和「有哪些工具」不算.
    # 三道闸都过了才放行; 天按 UTC 算 (和其他每日额度一样). 防的是客户端的模型陷进循环, 或者令牌泄露后被人刷
    mcp_calls_per_minute_per_token: int = 30
    mcp_calls_per_day_per_token: int = 500
    # 一个人所有令牌加起来 (多生成几个令牌绕不过去). 只在星星关着时用; 开着星星时总量由星星管 (mcp_calls_per_star)
    mcp_calls_per_day_per_user: int = 1000
    # 额度用完 / 超上限的提示里显示「升级 Pro」按钮 (docs/ideas/platform/quota-notice.md 第 3 条). 订阅上线前一直关着;
    # 上线后只改这一项, 网页和 App 不用重新发版
    upgrade_offer_enabled: bool = False
    # 公共知识库的入口 (首页 / 切换抽屉的「浏览公共知识库」、目录页、添加). None = 开发环境开、线上关 (上线时改成 true)
    public_libraries_enabled: bool | None = None
    # 公共知识库 (docs/ideas/rag/web-docs-source.md「公共知识库」): 平台建的库挂在这个「用户」名下 (不是真的账号, 登录不了)
    public_library_owner: str = "askfolio:public-libraries"
    # 每人最多添加几个公共库 (2026-12-01 定: 免费 3 个, Pro 25 个; Pro 等订阅上线再接, 现在所有人都是免费的数)
    public_libraries_free: int = 3
    public_libraries_pro: int = 25
    # 学习偏好里的「讲漏了要点时追问一次」开关: 第一版不显示 (2026-11-28 定). 追问是「学扎实」的关键,
    # 让人随手关掉反而学得不扎实; 后端照常默认追问一次, 设置和接口都在
    follow_up_switch_enabled: bool = False
    # 里程碑 + 分享卡 (docs/ideas/learn/milestone-share.md): 一轮练完时检查答满 100 题、练熟一份资料这类里程碑,
    # 达成了在这一轮的结果里带上, 前端整屏庆祝. None = 只在开发环境开. 关着时不检查也不记
    milestones_enabled: bool | None = None
    # 分享卡图片由网页画 (apps/web 的 /api/milestone-card), 网址上的数字由这里签名, 别人改不了.
    # 网页那边配同一个值 (SHARE_CARD_SECRET). 不配: 开发环境用固定的开发值, 其他环境不给分享网址
    share_card_secret: SecretStr | None = None
    share_card_base_url: str = "http://localhost:3001"  # 网页的地址 (线上: https://askfolio.net)

    # 星星 (docs/ideas/platform/stars.md): 问答、练习、拍照三个每天的计数合成一个余额. None = 只在开发环境开.
    # 关着时还是原来的三个计数; 开着时这三个计数 (free_turns_per_day / learn_free_rounds_per_day / photo_pages_per_day) 不再用
    stars_enabled: bool | None = None
    # 每天送几颗 (UTC 零点回满, 不累积). 只用网页 / 桌面端、没在 App 里登录过的人少一半 (和问答 6 / 3 次同一个道理)
    stars_per_day: int = 20
    stars_per_day_web: int = 10
    # 每个动作花几颗: 问一次 / 开一轮练习 (出卷、编程题也按这个) / 识别一页照片. 比例接近真实成本 (pricing.md 第一节)
    star_cost_ask: int = 1
    star_cost_learn: int = 4
    star_cost_photo: int = 1
    # MCP 的工具调用: 每人每天每这么多次花 1 颗 (预先扣: 第 1、11、21… 次各扣 1 颗). 理由见 docs/ideas/agent/mcp.md 十一
    mcp_calls_per_star: int = 10
    # 达成里程碑送几颗 (记进「奖励」, 不过期; 2026-12-02 定, 理由见 docs/release/stars-policy.md): 越往后的档送得越多
    star_reward_document: int = 30  # 练熟一份资料
    star_reward_answers: dict[int, int] = {100: 50, 500: 100, 1000: 150, 2000: 200, 5000: 300, 10000: 500}
    star_reward_days: dict[int, int] = {30: 100, 100: 200, 365: 500}
    # 加油包 (App 内购买, 消耗型): 商品 ID → 几颗 (记进「购买」). ID 要和 App Store Connect 里建的、
    # packages/core/src/stars.ts 的 STAR_PACKS 一致
    star_packs: dict[str, int] = {"askfolio.stars.100": 100, "askfolio.stars.350": 350, "askfolio.stars.800": 800}
    # 验证 App Store 交易用: App 的 bundle id 和 Apple ID (App Store Connect → App Information 里的数字; 验正式环境的交易要它)
    apple_bundle_id: str = "app.askfolio.mobile"
    apple_app_id: int | None = 6839946554

    e2b_api_key: SecretStr | None = None
    chunk_heading_break: float = Field(default=0.0, ge=0.0, le=1.0)
    # 子块算向量前, 在前面拼上 "文件名 > 各级标题" (只影响向量, 存的块不变). 见 app/rag/headers.py
    # 评测: 单独打开时难题略差, 不开
    chunk_context_headers: bool = False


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

    @model_validator(mode="after")
    def _faults_only_in_development(self) -> "Settings":
        """故障演练开关 (app/core/faults.py) 会让真的请求失败: 只许在开发环境开."""
        if self.faults and self.environment != "development":
            raise ValueError("ASKFOLIO_FAULTS is only allowed with ASKFOLIO_ENVIRONMENT=development")
        if self.fake_llm_seconds is not None and self.environment != "development":
            raise ValueError("ASKFOLIO_FAKE_LLM_SECONDS is only allowed with ASKFOLIO_ENVIRONMENT=development")
        return self

    @model_validator(mode="after")
    def _embedding_key_outside_development(self) -> "Settings":
        """开发环境以外必须有 embedding 的 key. 没有 key 时文档照常显示 ready, 只是不算向量,
        检索永远找不到它们, 用户也看不出哪里不对. 与其上线后才发现, 不如启动时就失败."""
        if self.environment != "development" and self.embedding_key is None:
            raise ValueError(
                "an embedding key is required outside development: "
                "set ASKFOLIO_EMBEDDING_API_KEY, or use the same provider for "
                "ASKFOLIO_LLM_PROVIDER and ASKFOLIO_EMBEDDING_PROVIDER "
                "and set ASKFOLIO_LLM_API_KEY "
                "(set ASKFOLIO_ENVIRONMENT=development for local runs)"
            )
        return self

    @model_validator(mode="after")
    def _aliyun_sms_complete(self) -> "Settings":
        """选了阿里云就要配全: 少一项的话, 启动时报错, 而不是等第一个人收不到验证码."""
        if self.sms_provider == "aliyun":
            missing = [
                name
                for name in (
                    "aliyun_access_key_id",
                    "aliyun_access_key_secret",
                    "aliyun_sms_sign_name",
                    "aliyun_sms_template_code",
                )
                if not getattr(self, name)
            ]
            if missing:
                names = ", ".join(f"ASKFOLIO_{n.upper()}" for n in missing)
                raise ValueError(f"ASKFOLIO_SMS_PROVIDER=aliyun needs {names}")
        return self

    @field_validator("min_app_version")
    @classmethod
    def _version_format(cls, v: str | None) -> str | None:
        """写错了 (比如 "v1.2", "1.2-beta") 就拒绝启动: App 那边按「数字.数字.数字」比大小, 认不出来就不拦, 等于没设."""
        if v is not None and not all(part.isdigit() for part in v.split(".")):
            raise ValueError('ASKFOLIO_MIN_APP_VERSION must look like "1.0.2"')
        return v

    @model_validator(mode="after")
    def _review_account_complete(self) -> "Settings":
        """审核账号: 号码和验证码要一起配;
        验证码必须是 6 位数字 (登录页只收 6 位), 且不能是开发用的 000000."""
        phone, code = self.review_phone, self.review_code
        if (phone is None) != (code is None):
            raise ValueError("set both ASKFOLIO_REVIEW_PHONE and ASKFOLIO_REVIEW_CODE, or neither")
        if phone is not None and code is not None:
            value = code.get_secret_value()
            if not (len(phone) == 11 and phone.isdigit()):
                raise ValueError("ASKFOLIO_REVIEW_PHONE must be an 11-digit mainland number")
            if not (len(value) == 6 and value.isdigit()) or value == "000000":
                raise ValueError("ASKFOLIO_REVIEW_CODE must be 6 digits and not 000000")
        return self

    @model_validator(mode="after")
    def _hybrid_needs_question_gate(self) -> "Settings":
        """混合检索里, 关键词找到的块不一定有向量分数, 没法逐块和阈值比: 只能看问题的最高分."""
        if self.retrieval_mode == "hybrid" and self.retrieval_min_score_scope == "chunk":
            raise ValueError(
                "ASKFOLIO_RETRIEVAL_MODE=hybrid needs ASKFOLIO_RETRIEVAL_MIN_SCORE_SCOPE=question"
            )
        return self

    @property
    def platform_provider(self) -> "ProviderId":
        """llm_provider 的精确类型.

        启动时 _known_provider 已经校验过它在目录里, 这里只是告诉类型检查器.
        """
        return cast("ProviderId", self.llm_provider)

    @property
    def milestones_on(self) -> bool:
        return self.milestones_enabled if self.milestones_enabled is not None else self.environment == "development"

    @property
    def stars_on(self) -> bool:
        return self.stars_enabled if self.stars_enabled is not None else self.environment == "development"

    @property
    def share_card_key(self) -> str | None:
        if self.share_card_secret is not None:
            return self.share_card_secret.get_secret_value()
        return DEV_SHARE_CARD_SECRET if self.environment == "development" else None

    @property
    def more_ways_on(self) -> bool:
        return self.more_ways_enabled if self.more_ways_enabled is not None else self.environment == "development"

    @property
    def web_fetch_trusts_fake_ip(self) -> bool:
        """本机代理的假 IP 段放不放行: 只在开发环境、并且显式打开时 (线上永远不放)."""
        return self.environment == "development" and self.web_fetch_dev_fake_ip

    @property
    def public_libraries_on(self) -> bool:
        if self.public_libraries_enabled is not None:
            return self.public_libraries_enabled
        return self.environment == "development"

    @property
    def mcp_on(self) -> bool:
        return self.mcp_enabled if self.mcp_enabled is not None else self.environment == "development"

    @property
    def photos_enabled(self) -> bool:
        if self.photo_upload_enabled is not None:
            return self.photo_upload_enabled
        return self.environment == "development"

    @property
    def gemini_key(self) -> SecretStr | None:
        """平台的 Gemini key (识别照片用): 平台 LLM 是 Gemini 就用它的 key, 否则看 embedding 是不是 Gemini."""
        if self.llm_provider == "gemini" and self.llm_api_key is not None:
            return self.llm_api_key
        return self.embedding_key if self.embedding_provider == "gemini" else None

    @property
    def embedding_key(self) -> SecretStr | None:
        """embedding 用的 key: 单独配了就用它, 否则和平台 LLM 同一家时借用平台的 key."""
        if self.embedding_api_key is not None:
            return self.embedding_api_key
        return self.llm_api_key if self.embedding_provider == self.llm_provider else None

    def is_demo_user(self, user_id: str) -> bool:
        """学习 / 建议问题用演示版 (不调模型, 结果固定) 的用户: 只在开发环境, 只给 e2e 测试用户."""
        return self.environment == "development" and user_id in self.learn_demo_users


@lru_cache
def get_settings() -> Settings:
    """缓存一份, 避免每个请求都重读环境变量."""
    return Settings()
