"""设置模块对外公开的函数.

    用谁的 key, 额度    Lease, acquire, refund, lease_for_round   (见 llm_access.py)
    记用量              UsageRecorder (每次调模型记一条, 数调了几次), platform_usage (平台的后台小调用)
    用户设置            get_user_settings
    用量流水            record_usage, Source
    计数器              try_consume_quota, refund_quota   (登录发短信的频率限制也用它)
"""

from app.modules.settings.repositories.llm_usage import Source
from app.modules.settings.repositories.llm_usage import record as record_usage
from app.modules.settings.repositories.quota import refund as refund_quota
from app.modules.settings.repositories.quota import try_consume as try_consume_quota
from app.modules.settings.repositories.user_settings import UserSettings
from app.modules.settings.repositories.user_settings import get as get_user_settings
from app.modules.settings.services.llm_access import (
    Lease,
    UsageRecorder,
    acquire,
    lease_for_round,
    platform_usage,
    refund,
)

__all__ = [
    "Lease",
    "Source",
    "UsageRecorder",
    "acquire",
    "UserSettings",
    "get_user_settings",
    "lease_for_round",
    "platform_usage",
    "record_usage",
    "refund",
    "refund_quota",
    "try_consume_quota",
]
