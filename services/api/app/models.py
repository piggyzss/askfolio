"""数据模型.

三层拆分 (和 Day1 的 taskapi 练习是同一套思路):
  KnowledgeBaseCreate - 客户端能传什么
  KnowledgeBase       - 服务端存什么, 返回什么
把它们合成一个类, 客户端就能伪造 id / owner_id / created_at.
"""

import re
from datetime import datetime
from typing import Annotated, Any, Literal

from pydantic import AfterValidator, BaseModel, Field

from app.errors import ErrorCode

# 它是一个 Pydantic 模型, FastAPI 一看到这种类型, 就知道要从请求体 JSON 里解析
# 校验不通过就自动返回 422, 函数根本不会被调用
# 对应Express中step2: 自己读请求体, 自己校验
# 可见性: 用枚举而不是 is_public 布尔值. 以后要加 "拿到链接才能看" (unlisted)
# 或 "分享给指定的人", 只是多一个枚举值, 不用改字段, 不用迁移数据.
#   private - 只有主人能看到
#   public  - 所有**登录用户**都能看到 (只读), 并出现在首页的 "公开知识库" 列表里
Visibility = Literal["private", "public"]


class KnowledgeBaseCreate(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    description: str = Field(default="", max_length=500)
    # 默认私有: 公开是一个需要用户主动做出的决定, 不能是默认值
    visibility: Visibility = "private"


class KnowledgeBaseUpdate(BaseModel):
    """PATCH 的请求体: 只传要改的字段, 没传的保持原样.

    三个字段都是可选的 - 和 KnowledgeBaseCreate 分开定义,
    否则 "name 必填" 和 "PATCH 只改 visibility" 就矛盾了.
    """

    name: str | None = Field(default=None, min_length=1, max_length=80)
    description: str | None = Field(default=None, max_length=500)
    visibility: Visibility | None = None


class KnowledgeBase(BaseModel):
    id: str
    owner_id: str
    name: str
    description: str
    visibility: Visibility
    document_count: int = 0
    created_at: datetime


# 文档的状态是给**用户**看的: 上传了没, 能不能问了, 失败了为什么.
# 任务 (Job) 的状态是给**系统**看的: 排队, 被谁领走, 试了几次.
# 两套状态故意分开 - 用户不需要知道 "第 2 次重试正在退避", 只需要知道 "处理中".
DocumentStatus = Literal["pending", "processing", "ready", "failed"]


class IndexStats(BaseModel):
    """索引完成后的统计, 文档 ready 时一起写入; 还没处理完时整个是 null.

    chars     字符数 (不是字节数)
    parents   切出了几个父块
    chunks    切出了几个子块 - 检索的单位, 所以界面上说的 "块" 指它
    """

    chars: int
    parents: int
    chunks: int


class Document(BaseModel):
    """文档的元数据.

    注意这里**没有**文件内容. 原始字节存在 document_blobs 集合里 (引用, 不是嵌入),
    理由见 repositories/documents.py 顶部的注释.
    """

    id: str
    kb_id: str
    owner_id: str
    filename: str
    content_type: str
    size_bytes: int
    status: DocumentStatus
    error: str | None = None
    stats: IndexStats | None = None
    created_at: datetime
    updated_at: datetime


class ChunkSpan(BaseModel):
    """块在原文里的位置, 不带文字: 前端已经有原文 (/content), 按区间去截就行, 不必再传一遍.

    注意区间是按 Python 的字符 (Unicode 码点) 算的. JS 字符串按 UTF-16 编码单元计数,
    emoji 这类字符占两个单元 - 前端要先把文本拆成码点数组再截, 不能直接 text.slice.
    """

    seq: int
    char_start: int
    char_end: int
    tokens: int


class ParentChunkSpan(ChunkSpan):
    children: list[ChunkSpan]


class DocumentContent(BaseModel):
    """文档的文本内容 (文档抽屉用).

    只返回解码后的文本, 不提供原始文件下载. 很大的文件只返回前 max_chars 个字符,
    truncated 告诉前端 "后面还有" - 页面渲染几 MB 的文本会卡, 而查看通常只需要看个大概.
    """

    id: str
    filename: str
    content_type: str
    # 规范文本的格式: 前端按它决定怎么渲染 (md, docx 是 markdown; txt, pdf 是 plain),
    # 不需要知道原文件是什么格式
    text_format: Literal["markdown", "plain"]
    text: str
    total_chars: int
    truncated: bool
    # 只有 PDF: 第 i 页从规范文本的第几个字开始. 前端用引用的字符区间查出 "在原文件的第几页"
    pages: list[int] | None = None


# - 回答引用的来源 -


class AnswerSource(BaseModel):
    """回答引用的一段原文: 回答里的 [n] 对应这里的 n.

    char_start / char_end 是这段在原文里的字符区间 (引用锚点): 前端打开文档时用它高亮.
    deleted: 这份文档后来被删了 (历史里的回答): 前端显示成灰色, 点不开.
    """

    n: int
    doc_id: str
    filename: str
    char_start: int
    char_end: int
    deleted: bool = False


# - 问答历史 -

# completed 正常说完 (包括被长度上限截断); stopped 用户中途停止
AskHistoryStatus = Literal["completed", "stopped"]


class AskHistoryItem(BaseModel):
    """一条问答历史 (只有知识库主人能看).

    stopped 时 answer 是已经生成的部分.
    """

    id: str
    question: str
    answer: str
    status: AskHistoryStatus
    model: str
    created_at: datetime
    # 这次回答检索到的来源 (回答里用 [n] 引用它们). 检索上线 (Day 6) 之前的记录是空的
    sources: list[AnswerSource] = []


# - 用户设置: 自己的模型和 key -

# 只能从服务商目录 (app/llm/providers.py) 里选; 不在里面的值由 Pydantic 直接 422
from app.llm.providers import ProviderId  # noqa: E402


class LlmProviderInfo(BaseModel):
    id: ProviderId
    name: str
    # 建议的模型名 (前端做下拉提示); 用户也可以手填别的
    models: list[str]
    key_url: str


class LlmCredential(BaseModel):
    """存着的 key 的 "名片": 不含 key 本身, 只有最后 4 位, 用来认出是哪一把."""

    provider: ProviderId
    model: str
    key_last4: str
    updated_at: datetime
    # 这个模型会不会收到用户设的 temperature (Claude, OpenAI 推理模型不收, 见 llm/providers.py)
    supports_temperature: bool


class FreeTurns(BaseModel):
    """平台免费额度今天的情况."""

    # 平台有没有配 key; 没配时只能用自己的 key
    available: bool
    limit: int
    used: int
    resets_at: datetime
    # 免费额度用的是哪个模型 (平台定的, 用户不能选)
    model: str
    # 免费回答的长度上限 (token): 用户设得再大, 免费回答也最多这么长
    max_output_tokens: int
    # 平台的模型会不会收到用户设的 temperature
    supports_temperature: bool


# 回答偏好: 写进系统提示词 (services/ask.py)
AnswerLanguage = Literal["auto", "en", "zh"]
AnswerLength = Literal["concise", "balanced", "detailed"]


class AnswerPreferences(BaseModel):
    # auto = 用提问的语言回答
    language: AnswerLanguage = "auto"
    length: AnswerLength = "balanced"


class GenerationSettings(BaseModel):
    """模型参数. None = 用模型的默认值."""

    # 0-1: 各家都支持的区间. 越低越稳定, 越高越发散
    temperature: float | None = Field(default=None, ge=0, le=1)
    # 回答最长多少 token. 免费回答另有上限 (FreeTurns.max_output_tokens)
    max_output_tokens: int | None = Field(default=None, ge=256, le=32000)


class LlmSettings(BaseModel):
    providers: list[LlmProviderInfo]
    credential: LlmCredential | None
    # 打开后: 有自己的 key 就一直用自己的, 不消耗免费额度
    prefer_own_key: bool
    free_turns: FreeTurns
    answer: AnswerPreferences
    generation: GenerationSettings


class LlmCredentialSave(BaseModel):
    """保存自己的 key.

    api_key 不传 = 沿用已经存着的那把 (只换模型时不用重新粘贴 key);
    换了服务商就必须传新的 - 旧 key 属于别的服务商.
    """

    provider: ProviderId
    model: str = Field(min_length=1, max_length=200)
    api_key: str | None = Field(default=None, min_length=8, max_length=500)


class LlmPreferenceUpdate(BaseModel):
    """只改传了的那几项. answer / generation 要整组传: 比如把 temperature 改回默认就传 null."""

    prefer_own_key: bool | None = None
    answer: AnswerPreferences | None = None
    generation: GenerationSettings | None = None


class UsageBySource(BaseModel):
    answers: int
    input_tokens: int
    output_tokens: int


class UsageSummary(BaseModel):
    """这个月 (UTC) 的用量. 只算写完的回答: 中途停止的没有用量记录."""

    since: datetime
    free: UsageBySource
    own_key: UsageBySource


class Page[T](BaseModel):
    items: list[T]
    total: int

    @classmethod
    def of(cls, items: list[T]) -> "Page[T]":
        """不分页的列表: total 就是条数. 以后真分页时 total 是总条数, 和 items 长度不同."""
        return cls(items=items, total=len(items))


# - 登录 (Next.js 服务端在登录那一刻调用, 见 app/routers/auth.py) -


def _normalize_phone(value: str) -> str:
    """规整成 11 位大陆手机号: 去掉空格, 横线, 前面的 +86 / 86. 不是手机号就报错 (→ 422).

    "+86 138-0013-8000" 和 "13800138000" 是同一个号码, 要变成同一个字符串,
    否则同一个人会因为输入格式不同, 登录成两个账号.
    """
    digits = re.sub(r"[\s-]", "", value)
    digits = re.sub(r"^(\+?86)(?=1\d{10}$)", "", digits)
    if not re.fullmatch(r"1[3-9]\d{9}", digits):
        raise ValueError("not a mainland China mobile number")
    return digits


PhoneNumber = Annotated[str, Field(max_length=20), AfterValidator(_normalize_phone)]


class OAuthSignIn(BaseModel):
    """GitHub / Google 登录成功后, 告诉后端 "这个第三方账号登录了", 换回我们的用户 id.

    不传邮箱: 我们不存邮箱 (见 app/repositories/users.py).
    """

    provider: Literal["github", "google"]
    provider_account_id: str = Field(min_length=1, max_length=100)
    name: str | None = Field(default=None, max_length=200)
    image: str | None = Field(default=None, max_length=1000)


class PhoneCodeRequest(BaseModel):
    phone: PhoneNumber
    # 发起请求的浏览器 IP (Next.js 从请求头里取了转过来): 按 IP 限制发送次数. 拿不到就不限
    client_ip: str | None = Field(default=None, max_length=64)


class PhoneCodeSent(BaseModel):
    resend_after: int  # 多少秒后才能再发 (前端倒计时)


class PhoneSignIn(BaseModel):
    phone: PhoneNumber
    code: str = Field(pattern=r"^\d{4,8}$")


class SignedInUser(BaseModel):
    """登录换回来的用户: id 写进登录会话, 之后每个请求的 X-User-Id 都是它."""

    id: str
    name: str | None
    image: str | None
    # 手机号用户没有名字时, 界面显示 "用户 8000" 这种 (尾号); 其他用户是 None
    phone_last4: str | None = None


# - 响应外壳: 所有 JSON 响应 (成功和失败) 都是 {code, message, data, ...} 这一个形状 -
#
#   成功  {"code": 0, "message": "ok", "data": <资源>}          HTTP 200 / 201
#   失败  {"code": 4040101, "message": "...", "data": null,
#          "retryable": false, "details": {}}                 HTTP 404 (= 错误码前三位)
#
# HTTP 状态码照常用真实的: 前端的 openapi-fetch, 浏览器开发者工具, 线上监控都按它区分成功和失败.
# code 只是把同一件事在 body 里再说一遍, 让前端不看状态码也能判断 (成功固定是 0, 失败是 7 位错误码).
# 不包外壳的只有三种: 204 删除 (没有 body), SSE 问答流 (事件有自己的格式), /health (给平台探活用).


class Resp[T](BaseModel):
    """成功响应的外壳. 路由的返回类型写成 Resp[KnowledgeBase], FastAPI 就按它生成响应和 OpenAPI;
    函数体里用 ok(...) 包一下返回值."""

    code: Literal[0] = 0
    message: str = "ok"
    data: T


def ok[T](data: T) -> Resp[T]:
    """成功响应: 把资源包进外壳."""
    return Resp[T](data=data)


class ErrorBody(BaseModel):
    """一个错误 (失败响应去掉 data 的部分). 流式问答中途出错时, SSE 的 error 事件的 data 就是这个形状.

    code      给程序判断 (前后端的契约, 见 errors.py 的编号规则)
    message   给开发者和日志看, 前端不直接展示
    retryable 前端据此决定要不要显示 "重试"
    details   给前端拼文案用的结构化参数, 比如 {"max_bytes": 4194304}
    """

    code: ErrorCode
    message: str
    retryable: bool
    details: dict[str, Any] = Field(default_factory=dict)


class ErrorResponse(ErrorBody):
    """所有失败响应的响应体: 和成功响应同一个外壳, data 是 null, 多出 retryable 和 details.
    包括 422 校验失败和 500.

    在路由的 responses= 里声明它, 错误响应才会出现在 OpenAPI 里 -
    不声明的话, 前端生成的类型里根本看不到 "这个接口会返回 404".
    """

    data: None = None


def error_response_doc(description: str) -> dict[str, Any]:
    """OpenAPI 里一条错误响应的声明, 用在 responses= 里.

    不写成 {"model": ErrorResponse}: 那样 FastAPI 会套用路由的 response_class,
    流式问答接口的错误就会被登记成 text/event-stream, 生成的前端类型就错了. 所以手写 content.
    """
    return {
        "description": description,
        "content": {
            "application/json": {"schema": {"$ref": "#/components/schemas/ErrorResponse"}}
        },
    }
