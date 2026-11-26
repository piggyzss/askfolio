"""个人访问令牌的生成、列表、撤销、核对 (repositories/access_tokens.py 有存储的说明).

令牌长这样: afp_ + 43 个随机字符 (32 字节). 开头的 afp_ 让人 (和代码扫描工具) 一眼认出这是 Askfolio 的令牌,
不小心提交进 git 时也容易被发现.
"""

import secrets
from datetime import UTC, datetime

from app.core.db import Database
from app.core.errors import AccessTokenLimitError
from app.core.logs import LogEvent, log_event
from app.modules.auth.repositories import access_tokens as repo
from app.modules.auth.schemas import AccessToken, AccessTokenCreated
from app.modules.auth.services import tokens

PREFIX = "afp_"
MAX_PER_USER = 10  # 一个人最多几个: 每个工具一个就够, 多了说明在随手生成, 应该先撤销旧的


def _view(doc: dict[str, object]) -> AccessToken:
    return AccessToken.model_validate({**doc, "id": doc["_id"]})


async def create(db: Database, user_id: str, name: str) -> AccessTokenCreated:
    if await repo.count_for_user(db, user_id) >= MAX_PER_USER:
        raise AccessTokenLimitError(
            f"at most {MAX_PER_USER} access tokens; revoke an old one first"
        )
    token = PREFIX + secrets.token_urlsafe(32)
    doc = await repo.insert(
        db,
        f"pat_{secrets.token_hex(6)}",
        user_id=user_id,
        name=name.strip(),
        prefix=token[:10],
        token_hash=tokens.token_hash(token),
        now=datetime.now(UTC),
    )
    log_event(LogEvent.ACCESS_TOKEN_CREATED, user=user_id, token=doc["_id"])
    return AccessTokenCreated(token=token, item=_view(doc))


async def list_tokens(db: Database, user_id: str) -> list[AccessToken]:
    return [_view(doc) for doc in await repo.list_for_user(db, user_id)]


async def revoke(db: Database, user_id: str, token_id: str) -> None:
    """撤销: 删掉这条. 不是自己的 / 不存在的: 什么都不做 (结果一样: 这个令牌不能用了)."""
    if await repo.delete(db, user_id, token_id):
        log_event(LogEvent.ACCESS_TOKEN_REVOKED, user=user_id, token=token_id)


async def resolve(db: Database, token: str) -> str | None:
    """请求里带来的令牌 → 用户 id. 不是我们的格式、不存在、已撤销 → None."""
    if not token.startswith(PREFIX):
        return None
    return await repo.resolve(db, tokens.token_hash(token), datetime.now(UTC))
