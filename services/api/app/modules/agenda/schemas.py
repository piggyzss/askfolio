"""每日计划的接口数据结构."""

from datetime import datetime

from pydantic import BaseModel


class TodayKb(BaseModel):
    kb_id: str
    name: str
    due: int  # 今天 (到今天结束) 到期的复习卡片数


class Today(BaseModel):
    """首页「今天」: 每个知识库今天到期多少张, 大约几分钟, 以及后台 Agent 写的一句提醒 (没有就是 null)."""

    date: str  # YYYY-MM-DD (UTC)
    due_total: int
    minutes: int
    by_kb: list[TodayKb]
    message: str | None = None
    updated_at: datetime | None = None  # 后台 Agent 最近一次跑完的时间 (没跑过是 null)
