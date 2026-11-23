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
    😀 这类基本平面之外的字符占两个单元 - 前端截取前要先换算 (viewers/offsets.ts), 不能直接 text.slice.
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


class AskSuggestion(BaseModel):
    """一道建议问题 (Ask 里没提问时显示): 从这份文档里出, 检索验证过, 点了能拿到带引用的回答."""

    question: str
    document_id: str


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


class Avatar(BaseModel):
    """头像有两种 (都没有时接口返回 null, 界面画默认头像):
    url     GitHub / Google 带来的图片地址
    upload  自己上传的图片. 图片从 GET /me/profile/avatar 取, version 每换一次加一 (拼进地址, 避开缓存)
    """

    kind: Literal["url", "upload"]
    url: str | None = None
    version: int | None = None


class SignedInUser(BaseModel):
    """登录换回来的用户: id 写进登录会话, 之后每个请求的 X-User-Id 都是它.
    name / avatar 是 "有效" 的: 自己设过昵称 / 头像就是自己设的, 没设过是登录方式带来的."""

    id: str
    name: str | None
    avatar: Avatar | None = None
    # 手机号用户没有名字时, 界面显示 "用户 8000" 这种 (尾号); 其他用户是 None
    phone_last4: str | None = None


class ProfileSettings(BaseModel):
    """设置页「个人资料」: 当前的有效资料 + 自己设过什么 (清空昵称 / 恢复默认头像后会变成什么)."""

    user: SignedInUser
    nickname: str | None  # 自己设的昵称; None = 没设过, 显示的是 provider_name 或手机尾号
    provider_name: str | None  # GitHub / Google 带来的名字
    provider_image: str | None  # GitHub / Google 带来的头像地址
    custom_avatar: bool  # 自己上传过头像; False = 用的是登录方式带来的 (或者没有)


class NicknameUpdate(BaseModel):
    # 空字符串或 null = 不用自己的昵称了, 恢复成登录方式带来的名字
    nickname: str | None = Field(default=None, max_length=30)


# - 手机 App 的令牌登录 (Day 15, 见 app/tokens.py 和 app/routers/sessions.py) -

# PKCE 的两样东西的格式 (RFC 7636): verifier 是 43-128 个 "不用转义的 URL 字符",
# challenge 是 sha256 的 base64url (固定 43 个字符)
CodeVerifier = Annotated[str, Field(pattern=r"^[A-Za-z0-9\-._~]{43,128}$")]
CodeChallenge = Annotated[str, Field(pattern=r"^[A-Za-z0-9\-_]{43}$")]


class AppPhoneCodeRequest(BaseModel):
    """App 直接请求发验证码. 没有 client_ip 字段: IP 由后端从请求本身取 (App 自己报的不可信)."""

    phone: PhoneNumber


class SignInCodeRequest(BaseModel):
    """网页 (已经登录) 替手机 App 要一个一次性登录码, 绑定 App 发起时给的 code_challenge."""

    code_challenge: CodeChallenge


class SignInCode(BaseModel):
    code: str


class CodeExchange(BaseModel):
    """App 拿网页交回来的登录码 + 自己留着的 code_verifier 换令牌."""

    code: str = Field(min_length=1, max_length=200)
    code_verifier: CodeVerifier


class AppleSignIn(BaseModel):
    identity_token: str = Field(min_length=1, max_length=10_000)
    # App 发起时生成的随机串原文 (交给 Apple 的是它的 sha256), 见 app/apple.py
    nonce: str = Field(min_length=16, max_length=200)
    # 只有第一次授权时 iPhone 才给名字, 之后是 None
    name: str | None = Field(default=None, max_length=200)


class RefreshRequest(BaseModel):
    refresh_token: str = Field(min_length=1, max_length=200)


class TokenPair(BaseModel):
    """登录 / 续期的结果. App 把两个令牌存进系统的安全存储 (iOS 钥匙串 / 安卓 Keystore)."""

    access_token: str
    refresh_token: str
    # 访问令牌还有多少秒过期. App 可以提前续, 也可以等收到 4010502 再续
    expires_in: int
    token_type: Literal["Bearer"] = "Bearer"
    user: SignedInUser


# - 学习 (一轮 10 道题, 见 app/routers/learn.py 和 docs/ideas/done/learn-graph.md) -


class LearnRoundCreate(BaseModel):
    """开一轮: 练什么 (范围) + 题型设置. 范围是哪个知识库由路径决定.

    level=report: 自适应的一轮 (docs/ideas/done/adaptive-tutor.md), 目标取自 report_id 那份学习报告;
    这一轮由模型决定下一步, 不看 preference. 练完自动生成一份新报告, 点评用 locale 写.
    """

    level: Literal["section", "document", "mixed", "question", "report"] = "mixed"
    document_id: str | None = None
    section_id: str | None = None
    question: str | None = Field(default=None, max_length=2000)  # Ask 带过来的一问
    report_id: str | None = None
    preference: Literal["auto", "quick", "explain", "cards"] = "auto"
    locale: Literal["en", "zh"] = "en"


class LearnAnswer(BaseModel):
    """交一道题的答案.

    index + follow_up 说明 "答的是哪一步": 第 index 题, 还是第 index 题的追问.
    和正在等的那一步对不上就拒绝 (重复提交, 两个标签页同时答).
    answer: 选择题是选项下标; 闪卡是 knew / again (自评); 用自己的话讲是用户写的话.
    """

    index: int = Field(ge=0)
    follow_up: bool = False
    # 自适应的一轮: 讲解卡上点 "懂了, 继续" 也走这里 (lesson=true, answer 随便填, 一般是 "ok")
    lesson: bool = False
    answer: str = Field(max_length=4000)


class LearnSource(BaseModel):
    """出处: 文件名 + 原文里的一句和前后文. doc_id + char_start / char_end 是这一句在文档里的位置
    (点出处打开文档抽屉并高亮); 不知道位置时没有, 出处就只能看不能点."""

    name: str
    before: str
    highlight: str
    after: str
    doc_id: str | None = None
    char_start: int | None = None
    char_end: int | None = None


class LearnQuestion(BaseModel):
    """给前端的一道题: **不带答案和讲解** (交了答案之后才在 LearnFeedback 里给).

    例外是闪卡: 翻过来就是看答案, 而且自己评记得怎么样, 没有对错可言, 所以背面和出处随题给.
    """

    id: str
    kind: Literal["choice", "explain", "card"]
    section_id: str
    prompt: str  # 题目; 闪卡是正面
    choices: list[str] | None
    back: str | None = None  # 闪卡的背面
    sources: list[LearnSource] = []  # 闪卡的出处 (其他题型交了答案才给)


class LearnFeedback(BaseModel):
    """上一道题的批改: 对不对, 正确答案 (用自己的话讲: 要点; 闪卡: 背面), 讲解和原文出处."""

    question_id: str
    right: bool
    answer: str
    correct_answer: int | str
    explanation: str
    sources: list[LearnSource]
    takeaway: str
    followed_up: bool
    covered: str | None  # 用自己的话讲: 讲到了什么
    missing: str | None  # 用自己的话讲: 漏了什么


class LearnFollowUp(BaseModel):
    """用自己的话讲漏了要点: 先告诉用户讲到了什么, 再追问一句. 题号不变, 用户再答一次."""

    question: str
    covered: str
    missing: str


class LearnReviewItem(BaseModel):
    """值得再看的一题: 题目, 要点一句话, 出处 (收获页只显示这些)"""

    question: LearnQuestion
    sources: list[LearnSource]
    takeaway: str


class LearnSummary(BaseModel):
    right: int
    total: int
    understood: list[str]  # 答对的题的收获一句话
    review: list[LearnReviewItem]  # 值得再看的: 答错的题
    # 只练一节时: 做完这一轮, 这一节变成哪一档 (收获页显示 "之前 → 之后"; 规则在 app/learn/progress.py)
    section_state: Literal["review", "familiar", "star"] | None = None


class LearnSectionView(BaseModel):
    """目录里的一节: 标题, 这个人现在的掌握程度."""

    id: str
    title: str
    state: Literal["new", "learning", "review", "familiar", "star"]


class LearnDocumentView(BaseModel):
    id: str
    title: str
    content_type: str
    sections: list[LearnSectionView]


class LearnUnfinished(BaseModel):
    """最近一轮没做完的 (首页的 Continue): 练的是什么, 答到第几题."""

    round_id: str
    level: Literal["section", "document", "mixed", "question", "report"]  # report: 自适应的一轮
    document_id: str | None
    section_id: str | None
    answered: int
    updated_at: datetime


class LearnPreference(BaseModel):
    """题型设置: 自动 (按每一节的掌握程度), 或者总是某一种. 每个人在每个知识库各一份"""

    preference: Literal["auto", "quick", "explain", "cards"]


class LearnOverview(BaseModel):
    """Learn 标签打开时要的全部: 文档 → 节 (带掌握程度), 没做完的一轮, 这个知识库的题型设置."""

    documents: list[LearnDocumentView]
    unfinished: LearnUnfinished | None
    preference: Literal["auto", "quick", "explain", "cards"] = "auto"


class LearnPastQuestion(BaseModel):
    round_id: str  # 哪一轮答的 (状态的依据按轮算: "上一轮 3 道对了 2 道")
    prompt: str
    kind: Literal["choice", "explain", "card"]
    right: bool
    answered_at: datetime
    explanation: str
    sources: list[LearnSource]


class LearnSectionDetail(BaseModel):
    """章节抽屉: 这个人在这一节答过的题. 状态不在这里: 总览里已经有了 (算它要读整个知识库的作答记录)."""

    id: str
    title: str
    past: list[LearnPastQuestion]


class LearnDictation(BaseModel):
    """语音作答: 系统识别出来的文字 (纠错前 / 纠错后)."""

    text: str = Field(max_length=4000)


class LearnReportCreate(BaseModel):
    """生成学习报告: 点评用哪种语言写 (界面语言)."""

    locale: Literal["en", "zh"] = "en"


class LearnReportSection(BaseModel):
    """报告里提到的一节: 在哪份文档, 现在在哪一档; 薄弱的节带着最近答错的那道题和它的原文."""

    doc_id: str
    doc_title: str
    section_id: str
    title: str
    state: Literal["new", "learning", "review", "familiar", "star"]
    missed: str | None = None  # 最近一道答错的题 (薄弱的节才有)
    source: LearnSource | None = None  # 那道题的出处, 点了看原文


class LearnReportCounts(BaseModel):
    """每一档有几节"""

    new: int = 0
    learning: int = 0
    review: int = 0
    familiar: int = 0
    star: int = 0


class LearnReportPrevious(BaseModel):
    """上一份报告的几个数, 用来写「比上次多掌握了几节」"""

    created_at: datetime
    practiced: int
    known: int


class LearnReport(BaseModel):
    """一个知识库的学习报告 (手动生成, 每次存一份快照). 数字都是程序算的, 只有 commentary 是模型写的.

    known = 熟悉 + 金星的节数. weak 是待巩固的节 (最多 5 个), strong 是金星的节, next 是下一步建议练的 (最多 3 个).
    """

    id: str
    kb_id: str
    created_at: datetime
    sections_total: int
    practiced: int  # 练过的节 (不是 new)
    known: int
    counts: LearnReportCounts
    answers: int  # 一共答了几道
    right: int  # 其中答对几道
    active_days: int  # 有作答的天数
    first_at: datetime | None
    last_at: datetime | None
    weak: list[LearnReportSection]
    strong: list[LearnReportSection]
    next: list[LearnReportSection]
    asked: int  # 在这个知识库里问过几个问题
    recent_questions: list[str]  # 最近问的几个
    previous: LearnReportPrevious | None
    commentary: str | None  # 模型写的两三句点评; 没配模型 / 出错时为空, 报告照样有


class LearnGoal(BaseModel):
    """自适应的一轮的一个目标 (一节). status 由代码从这一轮的作答算:
    practicing  还在练
    known       练熟了 (连续答对 2 道, 而且正确率及格)
    later       到了上限还没练熟, 下次再看"""

    section_id: str
    title: str
    document_title: str
    status: Literal["practicing", "known", "later"]
    attempts: list[bool] = []  # 这一轮在这个目标上每道题的对错, 按先后 (目标条上的短条)
    missed: str | None = None  # 学习报告里这一节最近答错的那道题


class LearnLesson(BaseModel):
    """讲解卡: 同一个目标连错两次时, 先用原文讲一讲 (带 [1] 出处), 用户点 "懂了" 再接着出题"""

    section_id: str
    text: str
    sources: list[LearnSource]


class LearnRound(BaseModel):
    """一轮的当前状态. 开一轮, 交答案, 刷新页面都返回它.

    in_progress: question 是正在等的那道题; feedback 是刚交的上一道的批改 (第一题时没有);
                 follow_up 不为空 = 正在等这道题的追问回答 (交答案时带 follow_up=true)
    finished:    question 是 null; summary 是这一轮的收获
    """

    id: str
    kb_id: str
    status: Literal["in_progress", "finished"]
    index: int  # 正在等第几题 (从 0 开始); 做完时等于 total
    total: int
    question: LearnQuestion | None
    follow_up: LearnFollowUp | None
    feedback: LearnFeedback | None
    summary: LearnSummary | None
    # ---- 自适应的一轮 (mode=adaptive) 才有内容; 固定的一轮: goals 空, 其余 null / false
    mode: Literal["fixed", "adaptive"] = "fixed"
    goals: list[LearnGoal] = []
    note: str | None = None  # 模型给的一句决策说明, 显示在题目 / 讲解卡上方
    lesson: LearnLesson | None = None  # 不为空 = 正在等用户读完讲解卡 (交答案时带 lesson=true)
    # 下一步还在后台准备 (模型在决定下一题): question 和 lesson 都是 null, 过一会儿再读这一轮
    preparing: bool = False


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
