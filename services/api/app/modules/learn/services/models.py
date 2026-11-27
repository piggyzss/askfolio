"""学习各功能 (一轮练习、出卷、编程题) 调模型要用的东西, 以及「用哪把 key」.

为什么收成一个基类: 三处原来各写一份 platform / factory / demo 三个字段, 每个服务里又各自写
「if demo: 演示版 else: 选 key、扣次数」. 现在:
  - 是不是演示用户, 在路由组装依赖时决定一次 (router.py 的 get_learning / get_exam_deps / get_coding_deps):
    演示用户拿到的出题批改器是演示版 (不调模型, 结果固定), demo=True
  - 服务里只调 new_lease / lease_again, 不再自己判断 demo; 演示模式的 key 是一把「不扣次数、不会被调到」的假 key,
    后面的流程 (记用量、出错退次数) 和真的一样走, 只是什么都不会发生 (演示版不调模型, 没扣过就没得退)

演示模式只给开发环境的 e2e 测试用户 (config.learn_demo_users), 见 app/modules/learn/graph/demo.py.
"""

from dataclasses import dataclass
from datetime import datetime
from typing import cast

from app.core.config import get_settings
from app.core.db import Database
from app.llm import GatewayFactory, LLMGateway
from app.modules.settings import api as llm_access


@dataclass(frozen=True, kw_only=True)
class LearnModels:
    platform: LLMGateway | None  # 平台的模型 (没配 key 时是 None)
    factory: GatewayFactory  # 用用户自己的 key 建网关
    demo: bool = False

    async def new_lease(self, db: Database, owner_id: str, now: datetime) -> llm_access.Lease:
        """开始一件要扣「学习」次数的事 (开一轮、出一份卷、出一道编程题): 选 key, 扣一次 (自己的 key 不扣)."""
        if self.demo:
            return self.demo_lease()
        stored = await llm_access.get_user_settings(db, owner_id)
        return await llm_access.acquire(
            db, self.platform, self.factory, owner_id, stored, now, purpose="learn"
        )

    async def lease_again(
        self, db: Database, owner_id: str, source: llm_access.Source
    ) -> llm_access.Lease:
        """接着用开始时选定的那一方的 key (批改、追问、提示), 不再扣次数."""
        if self.demo:
            return self.demo_lease()
        stored = await llm_access.get_user_settings(db, owner_id)
        return llm_access.lease_for_round(source, self.platform, self.factory, stored)

    def demo_lease(self) -> llm_access.Lease:
        """演示模式: 不扣额度, 也不记用量 (演示版的出题批改器不会调这个网关)."""
        s = get_settings()
        return llm_access.Lease(
            cast(LLMGateway, self.platform), "platform", s.platform_provider, "demo"
        )
