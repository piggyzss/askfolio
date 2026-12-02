"""「这个人在手机 App 里登录过没有」(= 买过 App): 免费问答的次数和每天送的星星都按它分两档.

由 auth 模块判断; auth 又要用 settings, 所以由入口 (main.py) 交过来, 不在这里 import.
没交过来 (单独测某个文件时) 一律当作 App 用户. 开发环境的 e2e 测试用户也当作 App 用户 (和 Learn 的那道门一样).
"""

from collections.abc import Awaitable, Callable

from app.core.config import get_settings
from app.core.db import Database

AppUserCheck = Callable[[Database, str], Awaitable[bool]]
_check: AppUserCheck | None = None


def use_app_user_check(check: AppUserCheck) -> None:
    global _check
    _check = check


async def is_app_user(db: Database, user_id: str) -> bool:
    if _check is None or get_settings().is_demo_user(user_id):
        return True
    return await _check(db, user_id)
