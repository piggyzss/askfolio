"""问答的请求 / 响应模型: 问答历史. 来源 (AnswerSource) 和建议问题定义在 documents/schemas.py."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel

from app.modules.documents.schemas import AnswerSource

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
