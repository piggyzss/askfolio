"""错误码和领域异常.

错误码是前后端之间的契约: 前端只按 code 判断发生了什么, 显示什么文案,
不解析 message (message 是写给开发者和日志看的英文).

编号规则: 7 位 = HTTP 状态码 (3 位) + 模块 (2 位) + 模块内序号 (2 位)
  模块: 00 通用  01 知识库  02 文档  03 问答  04 设置  05 登录  06 学习  07 个人资料  08 记忆
  例: 4090102 = 409 冲突 · 01 知识库 · 第 2 个

  - 模块按后端的业务对象分, 不按页面分: 同一个 "知识库不存在" 会出现在详情页, 上传, 提问里,
    它只能有一个编号; 页面会改版, 业务对象不会.
  - **已发布的编号不改, 不复用**. 废弃的编号空着 - 否则旧日志里的号和新代码里的号意思不一样.
  - HTTP 状态码由编号本身决定 (code.http_status), 不再另外维护一张对照表.
    代价是服务层不再完全不知道 HTTP: 领域异常带的错误码里含着状态码.
    换来的是 "错误码和状态码不可能对不上", 对一个只有 HTTP 一种入口的服务来说值得.

新增一个错误码之后要跑 `pnpm gen:api`, 前端的 ErrorCode 和文案表会因为缺这一项而编译失败.

领域异常仍然只描述 "发生了什么", 不构造 HTTP 响应.
同一个 service 函数被后台任务, CLI 脚本调用时, 抛出来的仍然是有意义的异常.
"""

from collections.abc import Mapping
from datetime import datetime
from enum import IntEnum, unique
from typing import ClassVar, Literal


# @unique: IntEnum 遇到重复的数字不会报错, 而是把后一个悄悄变成前一个的别名
@unique
class ErrorCode(IntEnum):
    # 00 通用
    INTERNAL_ERROR = 5000001
    VALIDATION_FAILED = 4220001
    UNAUTHORIZED = 4010001
    ROUTE_NOT_FOUND = 4040001
    METHOD_NOT_ALLOWED = 4050001
    # 01 知识库
    KB_NOT_FOUND = 4040101
    KB_HAS_NO_DOCUMENTS = 4090101
    KB_NOT_READY = 4090102
    GRAPH_BUILDING = 4090103
    SHARE_LINKS_UNAVAILABLE = 4040102
    # 公共知识库: 还没添加就想提问 / 练习 (403: 公共库本来就公开, 不用藏它存在不存在); 添加的个数到上限了
    PUBLIC_LIBRARY_NOT_ADDED = 4030101
    PUBLIC_LIBRARY_LIMIT = 4290101
    # 02 文档
    DOCUMENT_NOT_FOUND = 4040201
    UNSUPPORTED_FILE_TYPE = 4150201
    FILE_TOO_LARGE = 4130201
    DOCUMENT_NOT_RETRYABLE = 4090201
    DOCUMENT_UNREADABLE = 4220201
    # 正文字数超过上限 (max_document_chars): details.quota 说上限和这份有多少字
    DOCUMENT_TOO_LONG = 4130202
    # 网页不能导入: details.reason 说明原因 (robots / no_ai / tdm_reserved / login_required / blocked_address ...)
    WEB_PAGE_NOT_IMPORTABLE = 4220204
    # 02 文档 (拍照上传)
    PHOTO_PAGE_NOT_FOUND = 4040202
    PHOTO_UNSUPPORTED = 4150202
    PHOTO_TOO_BLURRY = 4220202
    PHOTO_UNREADABLE = 4220203
    PHOTO_PAGES_EXHAUSTED = 4290201
    # 存满了 (每人的文档份数 / 页数上限): details = {kind: documents | pages, used, limit}
    STORAGE_LIMIT_REACHED = 4030201
    PHOTOS_UNAVAILABLE = 5030201
    # 03 问答
    LLM_NOT_CONFIGURED = 5030301
    LLM_UNAVAILABLE = 5030302
    LLM_REQUEST_REJECTED = 5020301
    FREE_TURNS_EXHAUSTED = 4290301
    PLATFORM_BUDGET_EXHAUSTED = 4290302
    TOO_MANY_ANSWERS = 4290303
    USER_LLM_REJECTED = 4220301
    # 04 设置
    CREDENTIALS_NOT_CONFIGURED = 5030401
    API_KEY_REQUIRED = 4220401
    # 加油包 (App 内购买): 交易验不过 (签名不对、不是这个 App、不认识的商品) / 这笔交易已经算给了别的账号
    PURCHASE_INVALID = 4220402
    PURCHASE_TAKEN = 4090401
    # 05 登录 (手机号验证码)
    PHONE_CODE_INVALID = 4010501
    PHONE_CODE_TOO_FREQUENT = 4290501
    PHONE_NUMBER_REJECTED = 4220501
    PHONE_SIGN_IN_UNAVAILABLE = 5030501
    # 05 登录 (手机 App 的令牌, Day 15)
    ACCESS_TOKEN_INVALID = 4010502
    SESSION_EXPIRED = 4010503
    SIGN_IN_CODE_INVALID = 4010504
    APPLE_TOKEN_INVALID = 4010505
    TOKEN_SIGN_IN_UNAVAILABLE = 5030502
    APPLE_SIGN_IN_UNAVAILABLE = 5030503
    # 05 登录 (扫码登录网页)
    QR_LOGIN_NOT_FOUND = 4040501
    APP_REQUIRED = 4030501
    # 05 登录 (账号绑定: 一个账号挂几种登录方式)
    SIGN_IN_METHOD_IN_USE = 4090501
    LAST_SIGN_IN_METHOD = 4090502
    SIGN_IN_METHOD_EXISTS = 4090503
    WEB_ONLY = 4030502
    # 05 登录 (个人访问令牌: Claude Code / Cursor 通过 MCP 连接)
    ACCESS_TOKEN_LIMIT = 4290503
    ACCESS_TOKEN_REQUIRES_APP = 4030503
    # 06 学习
    LEARN_REQUIRES_APP = 4030601
    ROUND_NOT_FOUND = 4040601
    SECTION_NOT_FOUND = 4040602
    REPORT_NOT_FOUND = 4040603
    EXAM_NOT_FOUND = 4040604
    REVIEW_CARD_NOT_FOUND = 4040605
    CODING_EXERCISE_NOT_FOUND = 4040606
    ROUND_ANSWER_CONFLICT = 4090601
    NOTHING_TO_LEARN = 4090602
    EXAM_SUBMITTED = 4090603
    LEARN_ROUNDS_EXHAUSTED = 4290601
    ROUND_CALL_LIMIT = 4290602
    LEARN_GENERATION_FAILED = 5020601
    SANDBOX_UNAVAILABLE = 5030601
    # 07 个人资料 (昵称, 头像)
    AVATAR_NOT_FOUND = 4040701
    AVATAR_TOO_LARGE = 4130701
    AVATAR_UNSUPPORTED = 4150701
    # 08 记忆
    MEMORY_NOT_FOUND = 4040801

    @property
    def http_status(self) -> int:
        return self.value // 10000


# 所有「超过上限 / 额度用完」的错误, details 里都带同一个形状的 quota (2026-12-01 定, 见 docs/ideas/platform/quota-notice.md):
#   {"kind": 哪种上限, "limit": 上限, "used": 已经用了 / 这次有多少, "resets_at": 什么时候恢复 (没有就 None)}
# 前端只认这一个形状 (packages/core 的 quotaOf), 用同一个提示组件显示; 以后订阅上线, 提示里的「升级 Pro」也挂在这里.
# 原来顶层的 limit / resets_at 等字段照旧保留: 已经装在用户手机上的旧版 App 读的是它们.
QuotaKind = Literal[
    "ask",  # 每天的免费提问
    "learn",  # 每天的免费练习轮数
    "photo_pages",  # 每天识别的照片页数
    "stars",  # 星星 (开着 stars 时问答、练习、拍照都扣它; limit / used 是每天送的那部分)
    "web_imports",  # 每天导入的网页个数
    "access_tokens",  # 个人访问令牌个数 (不按天)
    "file_size",  # 一个文件的大小 (字节)
    "document_chars",  # 一份文档的正文字数
    "public_libraries",  # 添加的公共知识库个数 (不按天)
    "stored_documents",  # 存了几份文档 (每人的存储上限, 不按天)
    "stored_pages",  # 存了约多少页 (同上, 按子块数折算)
]


def quota_details(
    kind: QuotaKind,
    *,
    limit: int,
    used: int,
    resets_at: datetime | None = None,
    **extra: object,
) -> dict[str, object]:
    """超额错误的 details: 统一的 quota + 旧字段 (limit / resets_at) + 各自另外要带的 (extra)."""
    reset = resets_at.isoformat() if resets_at else None
    legacy: dict[str, object] = {"limit": limit} | ({"resets_at": reset} if reset else {})
    return legacy | extra | {"quota": {"kind": kind, "limit": limit, "used": used, "resets_at": reset}}


class DomainError(Exception):
    """所有领域异常的基类.

    子类用类属性声明 code 和 retryable; details 放给前端拼文案用的结构化参数
    (比如文件大小上限), 不要把它们拼进 message 再让前端去解析.
    没声明 code 的子类按 INTERNAL_ERROR 处理: 宁可报 500, 也不要假装是用户的错.
    """

    code: ClassVar[ErrorCode] = ErrorCode.INTERNAL_ERROR
    retryable: bool = False

    def __init__(
        self,
        message: str,
        *,
        details: Mapping[str, object] | None = None,
        retryable: bool | None = None,
    ) -> None:
        super().__init__(message)
        self.message = message
        self.details = dict(details or {})
        if retryable is not None:
            self.retryable = retryable


class UnauthorizedError(DomainError):
    """缺少用户身份, 或服务间密钥不对."""

    code = ErrorCode.UNAUTHORIZED


class NotFoundError(DomainError):
    """资源不存在, **或者存在但不属于当前用户**.

    两种情况故意不区分: 返回 403 等于告诉攻击者 "这个 id 是真的, 只是你没权限".
    """


class KnowledgeBaseNotFoundError(NotFoundError):
    code = ErrorCode.KB_NOT_FOUND


class DocumentNotFoundError(NotFoundError):
    code = ErrorCode.DOCUMENT_NOT_FOUND


class ConflictError(DomainError):
    """资源当前状态不允许这个操作."""


class CodingExerciseNotFoundError(NotFoundError):
    """这道编程题不存在, 或者不是你的."""

    code = ErrorCode.CODING_EXERCISE_NOT_FOUND


class SandboxUnavailableError(DomainError):
    """这台服务器不能运行代码 (没配沙箱, 或者线上配了不安全的本机沙箱): 编程题用不了."""

    code = ErrorCode.SANDBOX_UNAVAILABLE


class GraphBuildingError(ConflictError):
    """知识点图谱正在生成, 或者刚生成过 (几分钟内不重复花钱)."""

    code = ErrorCode.GRAPH_BUILDING


class ShareLinksUnavailableError(DomainError):
    """分享链接功能没开 (config.share_links_enabled). 用 404: 对用户来说就是 "这个链接 / 这个功能不存在",
    也不会像 5xx 那样被当成 "依赖出错" 记日志."""

    code = ErrorCode.SHARE_LINKS_UNAVAILABLE


class KnowledgeBaseEmptyError(ConflictError):
    """知识库里一份文档都没有, 没有可以回答的内容."""

    code = ErrorCode.KB_HAS_NO_DOCUMENTS


class KnowledgeBaseNotReadyError(ConflictError):
    """有文档, 但还没有一份处理完成.

    details 带上各状态的文档数, 前端据此区分 "稍等一下" 和 "全部失败了, 去重试".
    只有还在处理中的情况才值得重试.
    """

    code = ErrorCode.KB_NOT_READY


class DocumentNotRetryableError(ConflictError):
    """只有 failed 的文档能重试 (比如对一个还在跑的任务点 "重试")."""

    code = ErrorCode.DOCUMENT_NOT_RETRYABLE


class UnsupportedFileTypeError(DomainError):
    code = ErrorCode.UNSUPPORTED_FILE_TYPE


class FileTooLargeError(DomainError):
    code = ErrorCode.FILE_TOO_LARGE


class UnreadableContentError(DomainError):
    """文件内容无法按文本显示 (比如不是 UTF-8), 查看页打不开它."""

    code = ErrorCode.DOCUMENT_UNREADABLE


class WebPageNotImportableError(DomainError):
    """网页不能导入 (网站不允许、要登录、地址不安全、没有正文…). details.reason 是 app/rag/web 给的原因,
    前端按它给一句说明; 不是重试就能好的, 换一个网页."""

    code = ErrorCode.WEB_PAGE_NOT_IMPORTABLE


class DocumentTooLongError(DomainError):
    """正文字数超过上限 (max_document_chars): 索引要很久、检索也慢, 拆成几份再传. details 是 quota_details("document_chars")."""

    code = ErrorCode.DOCUMENT_TOO_LONG


class PublicLibraryNotAddedError(DomainError):
    """公共知识库要先添加到自己的列表, 才能提问、练习 (浏览目录、看文档不用). 前端看到它就显示「添加」."""

    code = ErrorCode.PUBLIC_LIBRARY_NOT_ADDED


class PublicLibraryLimitError(DomainError):
    """添加的公共知识库个数到上限了 (免费 3 个): 先移除一个. details 是 quota_details("public_libraries")."""

    code = ErrorCode.PUBLIC_LIBRARY_LIMIT


class PermanentJobError(DomainError):
    """任务失败, 而且**重试也不会好** (文件损坏, 编码不对, 原始数据丢失).

    worker 看到它就直接进 failed, 不浪费重试次数.
    其他异常 (网络抖动, 数据库超时) 默认当作可重试.
    这个区分很重要: 把所有错误都重试, 坏文件会占着 worker 白跑 N 次;
    把所有错误都不重试, 一次网络抖动就要用户手动点重试.

    它只在后台任务里出现, 不会变成 HTTP 响应, 所以没有自己的错误码.
    但有的失败要让用户看懂 (比如字数超了): 传 user_code (+ details), worker 把它和英文 message 一起记到文档上,
    前端按错误码显示本地化的一句话 (documents.schemas.Document.error_code).
    """

    def __init__(
        self,
        message: str,
        *,
        user_code: ErrorCode | None = None,
        details: Mapping[str, object] | None = None,
    ) -> None:
        super().__init__(message, details=details)
        self.user_code = user_code


class LLMError(DomainError):
    """LLM 网关的异常基类. 网关把 SDK 的各种异常都翻译成下面三种之一."""


class LLMNotConfiguredError(LLMError):
    """没有配置 API key. 部署问题, 不是用户的问题, 等多久都不会好."""

    code = ErrorCode.LLM_NOT_CONFIGURED


class LLMUnavailableError(LLMError):
    """暂时不可用: 超时, 网络断开, 限流 (429), 服务端 5xx / 过载.

    SDK 已经自动重试过了 (max_retries), 走到这里说明重试也没救回来.
    但过一会儿再试可能就好了, 所以 retryable.
    """

    code = ErrorCode.LLM_UNAVAILABLE
    retryable = True


class LLMRequestError(LLMError):
    """请求本身被拒: key 无效 (401), 参数错误 (400), 模型名不存在 (404).

    重试不会好, 是我们这边的配置或代码有问题 → 502 (上游拒绝了网关发出的请求).
    """

    code = ErrorCode.LLM_REQUEST_REJECTED


class FreeTurnsExhaustedError(DomainError):
    """今天的免费额度用完了, 用户也没有配置自己的 key.

    details 带 limit (每天几次) 和 resets_at (下次重置的时间),
    前端据此显示 "几点重置 / 去填自己的 key".
    不 retryable: 马上重试也一样, 要么等重置, 要么去设置页填 key.
    """

    code = ErrorCode.FREE_TURNS_EXHAUSTED


class PurchaseInvalidError(DomainError):
    """App Store 的交易验不过: 签名不对、不是这个 App 的、不认识的商品、已经退款. 不 retryable."""

    code = ErrorCode.PURCHASE_INVALID


class PurchaseTakenError(DomainError):
    """这笔 App Store 交易已经把星星加给了另一个账号 (同一笔交易只能用一次)."""

    code = ErrorCode.PURCHASE_TAKEN


class PlatformBudgetExhaustedError(DomainError):
    """平台模型今天的总花费到了熔断线 (config.platform_daily_token_budget), 免费的部分暂停到 UTC 零点.

    和 FreeTurnsExhaustedError 的区别: 那个是 "你今天的次数用完了", 这个是 "全平台今天的预算用完了",
    不是用户自己用多了. 填自己的 key 照样能用. details 带 resets_at.
    retryable: 过了零点 (或者作者调高了预算) 再试就好.
    """

    code = ErrorCode.PLATFORM_BUDGET_EXHAUSTED
    retryable = True


class TooManyAnswersError(DomainError):
    """这个人同时在出的回答太多了 (config.max_concurrent_answers): 等前面的写完 / 停掉再问.
    details 带 limit. retryable: 前面的一结束就能问."""

    code = ErrorCode.TOO_MANY_ANSWERS
    retryable = True


class UserLLMRejectedError(LLMError):
    """用户自己的 key / 模型被模型服务商拒绝了 (key 无效, 没余额, 模型名不对).

    和 LLMRequestError 分开: 那个是 "我们的配置有问题" (502, 用户无能为力);
    这个是 "用户的配置有问题", 前端要引导用户去设置页改.
    """

    code = ErrorCode.USER_LLM_REJECTED


class CredentialsNotConfiguredError(DomainError):
    """服务端没有配置加密主密钥, 不能保存用户的 key. 部署问题."""

    code = ErrorCode.CREDENTIALS_NOT_CONFIGURED


class ApiKeyRequiredError(DomainError):
    """换了模型服务商却没给 key (之前存的 key 属于别的服务商, 不能沿用)."""

    code = ErrorCode.API_KEY_REQUIRED


def llm_status_error(status_code: int) -> LLMError:
    """模型服务商返回的 HTTP 错误 → 我们的异常. 两个网关 (Claude, OpenAI 兼容) 共用这一条规则.

    429 / 5xx 是暂时的 (限流, 过载), 过一会儿可能就好;
    其余 4xx 是请求本身有问题 (key, 参数, 模型名).
    """
    if status_code == 429 or status_code >= 500:
        return LLMUnavailableError(f"LLM is busy (HTTP {status_code})")
    return LLMRequestError(f"LLM rejected the request (HTTP {status_code})")


# - 登录 (手机号验证码) -


class PhoneCodeInvalidError(DomainError):
    """验证码不对, 过期了, 或者被新发的一条顶掉了 (短信服务分不清这几种, 统一说 "不对或过期")."""

    code = ErrorCode.PHONE_CODE_INVALID


class PhoneCodeTooFrequentError(DomainError):
    """发验证码太频繁 (同一个号码 / 同一个 IP), 或校验次数太多.

    details 带 retry_after (秒): 前端据此显示倒计时. 短信按条收费, 不限制会被人刷.
    """

    code = ErrorCode.PHONE_CODE_TOO_FREQUENT


class PhoneNumberRejectedError(DomainError):
    """格式像手机号, 但短信服务说这个号码发不了 (空号, 不支持的号段)."""

    code = ErrorCode.PHONE_NUMBER_REJECTED


class PhoneSignInUnavailableError(DomainError):
    """手机号登录用不了: 线上没配短信服务, 或短信服务出错 / 欠费. 不是用户的错."""

    code = ErrorCode.PHONE_SIGN_IN_UNAVAILABLE


# - 登录 (手机 App 的令牌, 见 app/modules/auth/services/tokens.py) -


class AccessTokenInvalidError(DomainError):
    """访问令牌过期了, 或者不是我们签的. App 看到它就用刷新令牌续一次, 再重发请求."""

    code = ErrorCode.ACCESS_TOKEN_INVALID


class SessionExpiredError(DomainError):
    """刷新令牌不能用了: 过期, 已退出登录, 或者被用过两次 (疑似被偷, 整个登录一起作废).
    App 看到它就回登录页."""

    code = ErrorCode.SESSION_EXPIRED


class SignInCodeInvalidError(DomainError):
    """网页交回来的一次性登录码不对: 过期 (60 秒), 用过了, 或者 code_verifier 和发起时的对不上."""

    code = ErrorCode.SIGN_IN_CODE_INVALID


class AppleTokenInvalidError(DomainError):
    """Apple 的身份令牌验不过: 签名不对, 过期, 不是发给我们 App 的, 或 nonce 对不上."""

    code = ErrorCode.APPLE_TOKEN_INVALID


class QrLoginNotFoundError(DomainError):
    """扫码登录的二维码不存在, 过期了 (2 分钟), 或者已经确认 / 取消过."""

    code = ErrorCode.QR_LOGIN_NOT_FOUND


class AppRequiredError(DomainError):
    """这个操作只能在手机 App 里做 (比如确认扫码登录)."""

    code = ErrorCode.APP_REQUIRED


class SignInMethodInUseError(DomainError):
    """要绑的登录方式已经属于另一个有内容的账号: 两个都有数据的账号不合并 (改错了数据会串)."""

    code = ErrorCode.SIGN_IN_METHOD_IN_USE


class LastSignInMethodError(DomainError):
    """只剩这一种登录方式了, 解绑了就登录不了."""

    code = ErrorCode.LAST_SIGN_IN_METHOD


class SignInMethodExistsError(DomainError):
    """这个账号已经绑了这一种 (比如已经有一个 GitHub): 一种只绑一个, 先解绑再换."""

    code = ErrorCode.SIGN_IN_METHOD_EXISTS


class WebOnlyError(DomainError):
    """这个操作只能由网页 (Next.js 服务端) 发起: 比如绑定 GitHub / Google (要在网页上授权)."""

    code = ErrorCode.WEB_ONLY


class AccessTokenLimitError(DomainError):
    """个人访问令牌太多了 (每人 10 个): 先撤销旧的."""

    code = ErrorCode.ACCESS_TOKEN_LIMIT


class AccessTokenRequiresAppError(DomainError):
    """连接 AI 工具 (个人访问令牌 + MCP) 只开给在手机 App 里登录过的用户 (买过 App). 撤销不受限."""

    code = ErrorCode.ACCESS_TOKEN_REQUIRES_APP


class LearnRequiresAppError(DomainError):
    """网页版的 Learn 只开给在手机 App 里登录过的用户 (买过 App)."""

    code = ErrorCode.LEARN_REQUIRES_APP


class TokenSignInUnavailableError(DomainError):
    """令牌登录没开: 线上没配 token_secret. 部署问题."""

    code = ErrorCode.TOKEN_SIGN_IN_UNAVAILABLE


class AppleSignInUnavailableError(DomainError):
    """Apple 登录没开 (没配 apple_client_ids), 或者暂时取不到 Apple 的公钥."""

    code = ErrorCode.APPLE_SIGN_IN_UNAVAILABLE


# - 学习 -


class RoundNotFoundError(NotFoundError):
    """这一轮不存在, 不是你的, 或者放太久存档已经过期 (30 天)."""

    code = ErrorCode.ROUND_NOT_FOUND


class RoundAnswerConflictError(ConflictError):
    """交的不是正在等的那道题: 重复提交 (连点两下), 两个标签页同时答, 或这一轮已经做完.

    details 带 index (现在在等第几题, 做完了是 None): 前端据此刷新到当前这道题.
    """

    code = ErrorCode.ROUND_ANSWER_CONFLICT


class ExamNotFoundError(NotFoundError):
    """这套卷子不存在, 或者不是你的 (按样卷出的题, docs/ideas/learn/exam-from-sample.md)."""

    code = ErrorCode.EXAM_NOT_FOUND


class ReviewCardNotFoundError(NotFoundError):
    """这张复习卡片不存在, 或者不是你的."""

    code = ErrorCode.REVIEW_CARD_NOT_FOUND


class ExamSubmittedError(ConflictError):
    """这套卷子已经交过了 (连点两下, 两个标签页): 一套卷子只判一次分."""

    code = ErrorCode.EXAM_SUBMITTED


class NothingToLearnError(ConflictError):
    """这个范围里没有可以出题的原文 (还没有文档, 或者文档还没处理完)."""

    code = ErrorCode.NOTHING_TO_LEARN


class LearnRoundsExhaustedError(DomainError):
    """今天免费的学习轮数用完了, 用户也没有配置自己的 key. 和提问的免费额度分开算.

    details 带 limit (每天几轮) 和 resets_at (下次重置的时间), 和 FreeTurnsExhaustedError 一样.
    """

    code = ErrorCode.LEARN_ROUNDS_EXHAUSTED


class LearnGenerationError(DomainError):
    """模型出题 / 批改的输出用不了 (不是 JSON, 缺字段, 题数不对, 被截断). 重试一般就好."""

    code = ErrorCode.LEARN_GENERATION_FAILED
    retryable = True


class RoundCallLimitError(DomainError):
    """这一轮调模型的次数到上限了 (正常做完一轮用不到这么多; 一般是批改反复失败, 一直在重交).

    防止反复让模型出错来白调平台的模型. 开一轮新的就好.
    """

    code = ErrorCode.ROUND_CALL_LIMIT


class SectionNotFoundError(NotFoundError):
    """这一节不存在 (文档删了, 或者重新切节以后序号变了)."""

    code = ErrorCode.SECTION_NOT_FOUND


class ReportNotFoundError(NotFoundError):
    """这份学习报告不存在, 或者不是你在这个知识库里的 (从报告开自适应的一轮时)."""

    code = ErrorCode.REPORT_NOT_FOUND


# - 个人资料 -


class AvatarNotFoundError(NotFoundError):
    """没有上传过头像 (或者已经恢复成默认的)."""

    code = ErrorCode.AVATAR_NOT_FOUND


class AvatarTooLargeError(DomainError):
    """头像图片太大. 浏览器 / 手机会先缩到 256 像素再传, 正常不会超; details 带 max_bytes."""

    code = ErrorCode.AVATAR_TOO_LARGE


class AvatarUnsupportedError(DomainError):
    """不是 PNG / JPEG / WebP (按文件开头的字节判断, 不信文件名和声明的类型)."""

    code = ErrorCode.AVATAR_UNSUPPORTED


# - 记忆 -


class MemoryNotFoundError(NotFoundError):
    """这条记忆不存在 (在别处删掉了), 或者不是你的 (改记忆时)."""

    code = ErrorCode.MEMORY_NOT_FOUND


# - 拍照上传 (documents/photos) -


class PhotoPageNotFoundError(NotFoundError):
    """照片页不存在, 不是你的, 已经放进别的文档了, 或者草稿过期了 (确认放进知识库时)."""

    code = ErrorCode.PHOTO_PAGE_NOT_FOUND


class PhotoUnsupportedError(DomainError):
    """不是 JPEG / PNG / WebP, 或者图片坏了读不出来 (HEIC 要在手机上先转成 JPEG)."""

    code = ErrorCode.PHOTO_UNSUPPORTED


class PhotoTooBlurryError(DomainError):
    """照片太糊, 识别不准: 不花钱识别, 请用户重拍. details 带 sharpness 和 min_sharpness."""

    code = ErrorCode.PHOTO_TOO_BLURRY


class PhotoUnreadableError(DomainError):
    """照片上没认出文字, 或者模型的输出不可信 (被截断, 原地打转): 换个角度重拍, 或者手动输入."""

    code = ErrorCode.PHOTO_UNREADABLE


class StorageLimitReachedError(DomainError):
    """每人能存的文档份数或页数到上限了, 不能再加新文档 (已有的照常用).

    details: kind = "documents" (份数) | "pages" (页数, 由子块数换算), used, limit
    """

    code = ErrorCode.STORAGE_LIMIT_REACHED


class PhotoPagesExhaustedError(DomainError):
    """今天识别的页数用完了 (UTC 零点重置). details 带 limit."""

    code = ErrorCode.PHOTO_PAGES_EXHAUSTED


class PhotosUnavailableError(DomainError):
    """拍照上传没开 (线上升级 Gemini 付费层之前), 或者没配平台的 Gemini key."""

    code = ErrorCode.PHOTOS_UNAVAILABLE

