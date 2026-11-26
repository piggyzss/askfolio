"""注销账号: 删掉这个用户的全部数据 (怎么删, 删哪些, 见 auth/repositories/user_data.py).

网页 / 桌面端和手机 App 都走这一个接口 (DELETE /me). 删完之后:
  手机 App   刷新令牌删了, 手上的访问令牌最多再用 15 分钟, 之后续不上. App 自己立刻退出登录
  网页       Next.js 的会话 cookie 还在, 但用户文档没了, 读资料会得到「登录失效」.
             网页自己立刻退出登录
同一个手机号 / 第三方账号以后再登录, 就是一个全新的用户.
"""

from app.core.db import Database
from app.core.logs import LogEvent, log_event
from app.modules.auth.repositories import user_data


async def delete_account(db: Database, user_id: str) -> None:
    erased = await user_data.erase(db, user_id)
    # 日志里只有数量, 不记用户 id 以外的任何资料
    log_event(
        LogEvent.ACCOUNT_DELETED,
        user=user_id,
        knowledge_bases=erased.knowledge_bases,
        documents=erased.documents,
    )
