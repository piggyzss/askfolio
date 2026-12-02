"""一轮练习的请求 / 响应模型 (一轮默认 10 道题, 学习设置里能改成 5 / 15 / 20, 见 docs/ideas/agent/learn-graph.md; 自适应的一轮见 adaptive-tutor.md)."""

from typing import Literal

from pydantic import BaseModel, Field

from app.modules.learn.schemas import LearnSource


class LearnRoundCreate(BaseModel):
    """开一轮: 练什么 (范围) + 题型设置. 范围是哪个知识库由路径决定.

    level=report: 自适应的一轮 (docs/ideas/agent/adaptive-tutor.md), 目标取自 report_id 那份学习报告;
    这一轮由模型决定下一步, 不看 preference. 练完自动生成一份新报告, 点评用 locale 写.
    """

    level: Literal["section", "document", "mixed", "question", "report"] = "mixed"
    document_id: str | None = None
    section_id: str | None = None
    question: str | None = Field(default=None, max_length=2000)  # Ask 带过来的一问
    report_id: str | None = None
    # 不传: 用这个人的学习设置 (设置页 Preferences → Learn). 每轮几道题也取自学习设置
    preference: Literal["auto", "quick", "explain", "cards"] | None = None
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
    # 只练一节时: 做完这一轮, 这一节变成哪一档 (收获页显示 "之前 → 之后"; 规则在 app/modules/learn/graph/progress.py)
    section_state: Literal["review", "familiar", "star"] | None = None


class LearnMilestoneStats(BaseModel):
    """达成那一刻的累计数 (分享卡上印的就是它)"""

    answers: int  # 一共答了几道题
    sections_mastered: int  # 几节到了最高一档 (已掌握)
    documents: int  # 练过几份资料
    days: int  # 练过几天 (按天数, 不要求连续)


class LearnMilestoneNext(BaseModel):
    """下一个数量类里程碑还差多少 (星星抽屉的「怎么多拿」: 小圆环 + 奖励几颗)."""

    kind: Literal["answers", "days"]
    current: int  # 现在一共答了几道 / 练了几天
    target: int | None  # 下一档; 全到了是 null
    reward: int  # 到了送几颗 (星星没开是 0)


class LearnMilestone(BaseModel):
    """这一轮练完时达成的里程碑 (docs/ideas/learn/milestone-share.md). 一轮最多一个.
    answers   答满 count 道题        (分享卡 S1)
    days      练满 count 天, 不要求连续 (分享卡 S1)
    document  一份资料的 count 节全部到了最高一档 (分享卡 S2)"""

    kind: Literal["answers", "days", "document"]
    count: int
    document_title: str | None = None  # 只在 App 里显示; 分享卡上不印资料名
    stats: LearnMilestoneStats
    share_url: str | None  # 分享卡图片 (PNG); 没配签名时为 null, 界面不给分享
    reward: int = 0  # 奖励几颗星星 (星星上线前都是 0)


class LearnDictation(BaseModel):
    """语音作答: 系统识别出来的文字 (纠错前 / 纠错后)."""

    text: str = Field(max_length=4000)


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
    # 这一轮练完时达成的里程碑 (功能开关 milestones 开着才有); 刷新收获页时照样带上
    milestone: LearnMilestone | None = None
