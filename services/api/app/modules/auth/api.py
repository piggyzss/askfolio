"""登录模块对外公开的函数: 把用户资料整理成接口返回的「当前用户」.

users 集合归本模块, 但设置模块 (用户设置) 和个人资料模块 (昵称, 头像) 也存在每个人的用户文档里:
它们直接用 auth/repositories/users.py, 这是登记过的例外 (见 pyproject.toml 的 importlinter).

is_app_user: 这个人在手机 App 里登录过没有 (= 买过 App).
app_unlocked: App 用户才有的功能 (网页版的 Learn, 连接 AI 工具) 开不开: App 用户, 或请求来自 App,
  或开发环境的 e2e 测试用户. 各处的门都用它, 一个口径 (auth/services/app_access.py).
phone_sign_in_available: 手机号登录开没开 (界面开关 GET /app/config 用).
note_active: 记下这个人今天用过 (每个登录后的请求都调, 一个进程里一人一天只写一次库).
resolve_access_token / admit_token_call: MCP 用. 令牌 → TokenCaller (哪个令牌, 谁的);
  每次工具调用先 admit_token_call (限流 + 记用量), 被挡下返回 CallRefused.
erase_in_kb: 删掉一个人在一个知识库里的全部记录 (公共知识库「移除并删除我的记录」; 和注销账号同一张集合表).
"""

from datetime import UTC, date, datetime

from app.core.db import Database
from app.modules.auth.clients.sms import get_sms
from app.modules.auth.repositories import users as users_repo
from app.modules.auth.repositories.user_data import erase_in_kb
from app.modules.auth.repositories.users import is_app_user
from app.modules.auth.schemas import CallRefused, TokenCaller
from app.modules.auth.services.access_tokens import resolve as resolve_access_token
from app.modules.auth.services.app_access import app_unlocked
from app.modules.auth.services.identity import signed_in
from app.modules.auth.services.token_calls import admit as admit_token_call


def phone_sign_in_available() -> bool:
    """手机号登录能不能用: 有短信服务 (线上配了阿里云, 或开发环境的假短信). 界面按它决定显不显示手机号登录."""
    return get_sms() is not None


# 这个进程里今天已经记过的人: 用户 id → 日期. 一天只写一次库; 进程重启或多个实例时多写几次也没关系
# (mark_active 本身当天只改一次). 只留今天的, 不会越积越多
_SEEN: dict[str, date] = {}


async def note_active(db: Database, user_id: str) -> None:
    now = datetime.now(UTC)
    if _SEEN.get(user_id) == now.date():
        return
    if any(d != now.date() for d in _SEEN.values()):
        _SEEN.clear()
    await users_repo.mark_active(db, user_id, now)
    _SEEN[user_id] = now.date()


__all__ = [
    "CallRefused",
    "TokenCaller",
    "admit_token_call",
    "app_unlocked",
    "erase_in_kb",
    "is_app_user",
    "note_active",
    "phone_sign_in_available",
    "resolve_access_token",
    "signed_in",
]
