"""登录身份: 数据库里的用户资料 → 接口返回的「当前用户」. 登录, /me, 设置页都用它, 一个口径."""

from app.modules.auth.repositories import users
from app.modules.auth.schemas import Avatar, SignedInUser


def signed_in(profile: users.Profile) -> SignedInUser:
    """数据库里的资料 → 接口返回的用户 (登录, /me, 设置页都用它, 一个口径)."""
    return SignedInUser(
        id=profile.id,
        name=profile.name,
        avatar=Avatar(**profile.avatar) if profile.avatar else None,
        phone_last4=profile.phone_last4,
    )
