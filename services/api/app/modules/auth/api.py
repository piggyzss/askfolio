"""登录模块对外公开的函数: 把用户资料整理成接口返回的「当前用户」.

users 集合归本模块, 但设置模块 (用户设置) 和个人资料模块 (昵称, 头像) 也存在每个人的用户文档里:
它们直接用 auth/repositories/users.py, 这是登记过的例外 (见 pyproject.toml 的 importlinter).

is_app_user: 这个人在手机 App 里登录过没有 (= 买过 App). 网页版的 Learn 只开给 App 用户.
"""

from app.modules.auth.repositories.users import is_app_user
from app.modules.auth.services.access_tokens import resolve as resolve_access_token
from app.modules.auth.services.identity import signed_in

__all__ = ["is_app_user", "resolve_access_token", "signed_in"]
