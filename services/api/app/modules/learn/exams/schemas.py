"""按样卷出题的请求 / 响应模型 (docs/ideas/learn/exam-from-sample.md)."""

from dataclasses import dataclass
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

from app.modules.learn.schemas import LearnSource

ExamKind = Literal["choice", "true_false", "fill_blank", "short_answer"]


@dataclass(frozen=True)
class Grade:
    """一道简答题的批改结果 (模型给的, 或演示版固定的). 不是接口数据, 只在 writer → grading 之间传.

    放在这里而不是 writer.py: 算分的 grading.py 是纯函数, 只该依赖数据的形状, 不该 import 调模型的那一层.
    """

    score: float
    feedback: str


class ExamPart(BaseModel):
    """卷子的一部分 (一道大题): 题型、几道、每道几分. 蓝图里的一项, 用户可以改."""

    title: str = Field(min_length=1, max_length=120)
    kind: ExamKind
    count: int = Field(ge=1, le=20)
    points: float = Field(gt=0, le=50)
    instructions: str = Field(default="", max_length=500)


class ExamBlueprint(BaseModel):
    """卷子蓝图: 模型从样卷里读出来的格式 (不含样卷的题目内容), 用户确认 / 修改后用来出题.

    unsupported: 样卷里有、我们出不了的大题 (听力、看图…), 给用户看一眼.
    """

    title: str = Field(min_length=1, max_length=120)
    minutes: int = Field(ge=5, le=240)
    parts: list[ExamPart] = Field(min_length=1, max_length=8)
    unsupported: list[str] = Field(default_factory=list, max_length=8)


class ExamBlueprintRequest(BaseModel):
    """拿一份已经上传到这个知识库的文档当样卷."""

    sample_doc_id: str
    locale: Literal["en", "zh"] = "en"


class ExamCreate(BaseModel):
    """按蓝图出一套卷子. doc_ids: 从哪些文档出 (不传 = 知识库里除了样卷的全部)."""

    blueprint: ExamBlueprint
    doc_ids: list[str] | None = None
    exclude_doc_id: str | None = None  # 样卷本身不拿来出题
    locale: Literal["en", "zh"] = "en"


class ExamQuestionView(BaseModel):
    """作答时看到的一道题 (没有答案). choice 有 4 个选项, 答案交选项字母 A–D; true_false 交 true / false."""

    id: str
    prompt: str
    options: list[str] | None = None


class ExamPartView(BaseModel):
    title: str
    kind: ExamKind
    points: float
    instructions: str
    questions: list[ExamQuestionView]


class ExamQuestionResult(BaseModel):
    """判完分的一道题: 得分、标准答案、解析、出处; 简答题还有批改意见."""

    id: str
    answer: str  # 交的答案 (没答是空字符串)
    score: float
    max_score: float
    correct: bool  # 拿满分
    expected: str
    explanation: str
    feedback: str = ""
    source: LearnSource | None = None


class ExamPartResult(BaseModel):
    title: str
    score: float
    max_score: float


class ExamResult(BaseModel):
    score: float
    max_score: float
    parts: list[ExamPartResult]
    questions: list[ExamQuestionResult]


class Exam(BaseModel):
    id: str
    kb_id: str
    title: str
    minutes: int
    parts: list[ExamPartView]
    created_at: datetime
    submitted_at: datetime | None = None
    result: ExamResult | None = None


class ExamSubmit(BaseModel):
    """交卷: 题目 id → 答案. 没答的题可以不传."""

    answers: dict[str, str] = Field(default_factory=dict)


class ExamSummary(BaseModel):
    """知识库里做过的卷子 (列表用)."""

    id: str
    title: str
    created_at: datetime
    score: float | None = None
    max_score: float
