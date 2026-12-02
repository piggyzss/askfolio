"""学习的请求 / 响应模型: 总览, 章节, 报告, 以及几个子目录共用的出处 LearnSource.

子目录各有自己的: 一轮练习 rounds/schemas.py, 按样卷出题 exams/schemas.py, 复习 review/schemas.py, 编程题 coding/schemas.py."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel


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
    total: int = 10  # 这一轮一共几道题 (每轮题数能设了以后各轮不一样; 以前的轮次都是 10)
    updated_at: datetime


class LearnPreference(BaseModel):
    """题型设置 (旧接口 PUT /knowledge-bases/{kb_id}/learn/preference 用, 现在改的是全局的学习设置)."""

    preference: Literal["auto", "quick", "explain", "cards"]


class LearnSettings(BaseModel):
    """学习设置: 每个人一份, 所有知识库通用 (设置页 Preferences → Learn).

    preference: 题型. 自动 (按每一节的掌握程度), 或者总是某一种; 一轮里仍然可以临时换.
    round_length: 每轮几道题.
    follow_up: 「用自己的话讲」漏了要点时追问一次
        (关掉就直接给出讲解, 记成没答对).
    """

    preference: Literal["auto", "quick", "explain", "cards"] = "auto"
    round_length: Literal[5, 10, 15, 20] = 10
    follow_up: bool = True


class LearnSettingsUpdate(BaseModel):
    """只改传了的那几项."""

    preference: Literal["auto", "quick", "explain", "cards"] | None = None
    round_length: Literal[5, 10, 15, 20] | None = None
    follow_up: bool | None = None


class LearnOverview(BaseModel):
    """Learn 标签打开时要的全部: 文档 → 节 (带掌握程度), 没做完的一轮, 这个人的题型设置."""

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

    known = 熟悉 + 已掌握的节数. weak 是待巩固的节 (最多 5 个), strong 是已掌握的节, next 是下一步建议练的 (最多 3 个).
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
