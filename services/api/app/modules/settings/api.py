"""设置模块对外公开的函数.

    用谁的 key, 额度    Lease, acquire, refund, lease_for_round   (见 llm_access.py)
    记用量              UsageRecorder (每次调模型记一条, 数调了几次), platform_usage (平台的后台小调用)
    用户设置            get_user_settings
    用量流水            record_usage, Source
    计数器              try_consume_quota, refund_quota   (登录发短信的频率限制也用它)
                        add_quota (不设上限地加, 返回加完的总数: MCP 数今天第几次调用)
    星星                spend_stars, refund_stars, grant_stars, stars_exhausted_details, star_cost
                        (拍照按页花、里程碑奖励; 问答和练习的在 acquire 里自动花. 见 stars.py)
    平台花费熔断        ensure_platform_budget (没预算了就报错), platform_budget_left (只问不报错)
                        (见 platform_budget.py; 记账在 record_usage 里自动做)
    同时在出的回答      take_answer_slot (流式回答: 流结束时 release), hold_answer_slot (普通请求: async with)
                        (见 answer_slots.py)
"""

from app.modules.settings.repositories.llm_usage import Source
from app.modules.settings.repositories.quota import add as add_quota
from app.modules.settings.repositories.quota import count as quota_count
from app.modules.settings.repositories.quota import refund as refund_quota
from app.modules.settings.repositories.quota import try_consume as try_consume_quota
from app.modules.settings.repositories.user_settings import UserSettings
from app.modules.settings.repositories.user_settings import get as get_user_settings
from app.modules.settings.services.answer_slots import Slot as AnswerSlot
from app.modules.settings.services.answer_slots import hold as hold_answer_slot
from app.modules.settings.services.answer_slots import take as take_answer_slot
from app.modules.settings.services.app_users import use_app_user_check
from app.modules.settings.services.llm_access import (
    Lease,
    UsageRecorder,
    acquire,
    lease_for_round,
    platform_usage,
    record_usage,
    refund,
)
from app.modules.settings.services.platform_budget import ensure as ensure_platform_budget
from app.modules.settings.services.platform_budget import left as platform_budget_left
from app.modules.settings.services.stars import StarCharge
from app.modules.settings.services.stars import cost as star_cost
from app.modules.settings.services.stars import exhausted_details as stars_exhausted_details
from app.modules.settings.services.stars import grant as grant_stars
from app.modules.settings.services.stars import refund as refund_stars
from app.modules.settings.services.stars import spend as spend_stars

__all__ = [
    "AnswerSlot",
    "add_quota",
    "Lease",
    "Source",
    "StarCharge",
    "grant_stars",
    "refund_stars",
    "spend_stars",
    "star_cost",
    "stars_exhausted_details",
    "UsageRecorder",
    "acquire",
    "UserSettings",
    "get_user_settings",
    "ensure_platform_budget",
    "hold_answer_slot",
    "lease_for_round",
    "platform_budget_left",
    "platform_usage",
    "record_usage",
    "refund",
    "refund_quota",
    "take_answer_slot",
    "try_consume_quota",
    "quota_count",
    "use_app_user_check",
]
