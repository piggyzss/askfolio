"""账号绑定: 一个用户挂几种登录方式 (docs/ideas/account/account-linking.md).

登录方式存在 accounts 集合里, 一条「登录方式 → 用户」. 绑定就是多挂一条 user_id 指向同一个人;
之后用哪种方式登录, 进来都是同一个人、同一批知识库.

规则:
  - 一种登录方式只挂一个 (一个 GitHub、一个手机号…): 设置页一种一行, 解绑按种类.
  - 要绑的这种已经属于另一个账号:
      那个账号没有任何内容 (知识库、提问、作答、报告), 而且只有这一种登录方式 → 挪过来, 那个空账号删掉
      否则拒绝 (SignInMethodInUseError): 两个都有数据的账号不合并, 把 owner_id 全部改一遍, 改错了数据就串了
  - 解绑: 至少留一种, 否则登录不了.
  - 绑定、解绑都记日志 (L0506 / L0507).

GitHub / Google 的绑定只能由网页发起 (要在网页上授权), 网页服务端授权完再调 bind_oauth;
它相信调用方说的「这个 GitHub 账号是他的」, 所以只给 Next.js 那条路 (见 router_sessions.py).
"""

from datetime import UTC, datetime

from app.core.db import Database
from app.core.errors import LastSignInMethodError, SignInMethodExistsError, SignInMethodInUseError
from app.core.logs import LogEvent, log_event
from app.modules.auth.clients.sms import SmsVerifier
from app.modules.auth.repositories import accounts, user_data
from app.modules.auth.schemas import SignInMethod
from app.modules.auth.services import account, auth


async def list_methods(db: Database, user_id: str) -> list[SignInMethod]:
    """手机号只给尾号 (完整号码在 _id 里, 不往外给)."""
    rows = await accounts.list_for_user(db, user_id)
    return [
        SignInMethod.model_validate(
            {
                "provider": row["provider"],
                "label": str(row["_id"]).split(":", 1)[1][-4:]
                if row["provider"] == "phone"
                else "",
                "created_at": row["created_at"],
            }
        )
        for row in rows
    ]


async def _bind(db: Database, user_id: str, provider: str, account_id: str) -> None:
    owner = await accounts.find_user_id(db, provider, account_id)
    if owner == user_id:
        return  # 已经是自己的: 什么都不用做 (重复点了绑定)
    mine = await accounts.list_for_user(db, user_id)
    if any(row["provider"] == provider for row in mine):
        raise SignInMethodExistsError(f"already has a {provider} sign-in; remove it first")
    now = datetime.now(UTC)
    if owner is None:
        await accounts.link(db, provider, account_id, user_id, now)
    else:
        # 属于另一个账号: 那个账号空着、而且只有这一种登录方式, 才挪过来 (挪完它就没用了, 删掉)
        if await user_data.has_content(db, owner) or await accounts.count_for_user(db, owner) > 1:
            raise SignInMethodInUseError(
                f"this {provider} sign-in belongs to another account with its own data"
            )
        if not await accounts.move(db, provider, account_id, owner, user_id):
            raise SignInMethodInUseError("the sign-in method changed hands meanwhile; try again")
        await account.delete_account(db, owner)
    log_event(
        LogEvent.SIGN_IN_METHOD_LINKED, user=user_id, provider=provider, merged=owner is not None
    )


async def bind_phone(
    db: Database, sms: SmsVerifier, user_id: str, phone: str, code: str
) -> list[SignInMethod]:
    """绑定手机号: 和登录一样先核对验证码 (同样限次数)."""
    await auth.verify_phone_code(db, sms, phone, code)
    await _bind(db, user_id, "phone", phone)
    return await list_methods(db, user_id)


async def bind_oauth(
    db: Database, user_id: str, provider: str, provider_account_id: str
) -> list[SignInMethod]:
    await _bind(db, user_id, provider, provider_account_id)
    return await list_methods(db, user_id)


async def unbind(db: Database, user_id: str, provider: str) -> list[SignInMethod]:
    methods = await list_methods(db, user_id)
    if not any(m.provider == provider for m in methods):
        return methods
    if len(methods) <= 1:
        raise LastSignInMethodError("cannot remove the only sign-in method")
    await accounts.unlink(db, user_id, provider)
    log_event(LogEvent.SIGN_IN_METHOD_UNLINKED, user=user_id, provider=provider)
    return await list_methods(db, user_id)
