"""图要用到的两件外部的事, 写成接口 (Protocol): 节点只认接口, 不认具体实现.

    PassageSource   取出要考的原文片段 (以后: 从章节 / 检索里取)
    QuestionWriter  按原文和题型, 一次出一批题 (以后: 调 LLM 网关)

这样 Day 10 可以先用假的实现把整张图跑通 (测试里);
真的实现 (Day 12 接模型, Day 13 切节) 换进来时图不用改.
和问答链路一样: 业务代码只认自己定义的类型, 不认 SDK.
"""

from collections.abc import Sequence
from typing import Protocol

from app.learn.state import Mode, Passage, Question, Scope


class PassageSource(Protocol):
    async def passages_for(self, scope: Scope) -> list[Passage]:
        """这一轮要考的原文片段.

        一节: 这一节的段落; 一份文档: 每节取一些; 混合: 按 Next up 规则挑节
        """
        ...


class QuestionWriter(Protocol):
    async def write_batch(self, plan: Sequence[tuple[Passage, Mode]]) -> list[Question]:
        """一次出一批题: plan 里每一项是 (出自哪段原文, 用什么题型), 返回同样多、同样顺序的题.

        一次调用出完一整轮 (docs/ideas/learn-graph.md 第七节): 后面每道题都不用再等模型.
        """
        ...
