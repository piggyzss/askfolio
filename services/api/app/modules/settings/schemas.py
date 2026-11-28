"""用户设置的请求 / 响应模型: 自己的模型和 key, 回答偏好, 用量."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

from app.llm.providers import ProviderId

# - 用户设置: 自己的模型和 key -

# 只能从服务商目录 (app/llm/providers.py) 里选; 不在里面的值由 Pydantic 直接 422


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
    limit: int  # 这个人今天几次: 在 App 里登录过的 6 次, 只用网页的 3 次
    used: int
    # 只用网页的人: 在 App 里登录后每天几次 (设置页和用完时的提示要说); 已经是 App 用户时是 None
    app_limit: int | None = None
    resets_at: datetime
    # 免费额度用的是哪个模型 (平台定的, 用户不能选)
    model: str
    # 免费回答的长度上限 (token): 用户设得再大, 免费回答也最多这么长
    max_output_tokens: int
    # 平台的模型会不会收到用户设的 temperature
    supports_temperature: bool


# 回答偏好: 写进系统提示词 (ask/services/ask.py)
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


class AppConfig(BaseModel):
    """App 一打开就问的几件事 (不用登录): 自己的版本还能不能用, 哪些功能开着.

    功能开关以后端为准: 线上关着的功能 (比如还没开的拍照上传), App 就不显示入口,
    而不是让用户点进去才看到「暂时不可用」.
    """

    min_app_version: str | None  # 比它旧的 App 要先更新; null = 不拦
    photo_upload: bool  # 拍照上传开没开


class UsageBySource(BaseModel):
    answers: int
    input_tokens: int
    output_tokens: int


class UsageSummary(BaseModel):
    """这个月 (UTC) 的用量. 只算写完的回答: 中途停止的没有用量记录."""

    since: datetime
    free: UsageBySource
    own_key: UsageBySource
