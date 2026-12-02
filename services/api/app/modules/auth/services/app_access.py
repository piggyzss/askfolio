"""「这个人能不能用 App 用户才有的功能」: 网页版的 Learn、连接 AI 工具 (个人访问令牌 + MCP) 都问这一处.

App 付费下载, 在 App 里登录过 (users.app_since) = 买过 App. 另外两种情况也放行:
- 请求本身来自 App (带访问令牌): App 在登录 / 续期时才打标记, 功能上线那一刻
  App 手上还拿着旧的访问令牌, 不能被误锁.
- 开发环境的 e2e 测试用户 (config.learn_demo_users): 它们只走网页, 没法在 App 里登录.
"""

from app.core.config import get_settings
from app.core.db import Database
from app.modules.auth.repositories.users import is_app_user


async def app_unlocked(db: Database, user_id: str, *, from_app: bool = False) -> bool:
    if from_app or get_settings().is_demo_user(user_id):
        return True  # 不查库
    return await is_app_user(db, user_id)
