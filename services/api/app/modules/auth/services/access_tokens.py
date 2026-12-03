"""个人访问令牌的生成、列表、撤销、核对 (repositories/access_tokens.py 有存储的说明).

令牌长这样: afp_ + 43 个随机字符 (32 字节). 开头的 afp_ 让人 (和代码扫描工具) 一眼认出这是 Askfolio 的令牌,
不小心提交进 git 时也容易被发现.
"""

import secrets
from datetime import UTC, datetime

from app.core.db import Database
from app.core.errors import AccessTokenLimitError, quota_details
from app.core.logs import LogEvent, log_event
from app.modules.auth.repositories import access_token_usage
from app.modules.auth.repositories import access_tokens as repo
from app.modules.auth.schemas import (
    AccessToken,
    AccessTokenCreated,
    AccessTokenUsage,
    TokenCaller,
)
from app.modules.auth.services import token_calls, tokens

PREFIX = "afp_"
MAX_PER_USER = 10  # 一个人最多几个: 每个工具一个就够, 多了说明在随手生成, 应该先撤销旧的


def _view(
    doc: dict[str, object], by_tool: dict[str, int] | None = None, stars: int = 0
) -> AccessToken:
    by_tool = dict(sorted((by_tool or {}).items(), key=lambda kv: (-kv[1], kv[0])))
    usage = AccessTokenUsage(total=sum(by_tool.values()), by_tool=by_tool, stars=stars)
    return AccessToken.model_validate({**doc, "id": doc["_id"], "usage_7d": usage})


async def create(db: Database, user_id: str, name: str) -> AccessTokenCreated:
    used = await repo.count_for_user(db, user_id)
    if used >= MAX_PER_USER:
        raise AccessTokenLimitError(
            f"at most {MAX_PER_USER} access tokens; revoke an old one first",
            details=quota_details("access_tokens", limit=MAX_PER_USER, used=used),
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
    docs = await repo.list_for_user(db, user_id)
    calls, stars = await token_calls.usage_by_token(db, [str(d["_id"]) for d in docs])
    return [_view(doc, calls.get(str(doc["_id"])), stars.get(str(doc["_id"]), 0)) for doc in docs]


async def revoke(db: Database, user_id: str, token_id: str) -> None:
    """撤销: 删掉这条和它的用量. 不是自己的 / 不存在的: 什么都不做 (结果一样: 这个令牌不能用了)."""
    if await repo.delete(db, user_id, token_id):
        await access_token_usage.delete_for_token(db, token_id)
        log_event(LogEvent.ACCESS_TOKEN_REVOKED, user=user_id, token=token_id)


async def resolve(db: Database, token: str) -> TokenCaller | None:
    """请求里带来的令牌 → 哪个令牌、谁的. 不是我们的格式、不存在、已撤销 → None."""
    if not token.startswith(PREFIX):
        return None
    found = await repo.resolve(db, tokens.token_hash(token), datetime.now(UTC))
    return TokenCaller(token_id=found[0], user_id=found[1]) if found else None
