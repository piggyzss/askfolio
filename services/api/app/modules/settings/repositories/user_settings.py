"""用户设置的数据访问层. 设置存在用户自己的文档里 (users 集合, 见 users.py),
这里只读写其中设置的几个字段:

    {
      _id: "github:1",                                                ← 用户 id
      llm: { provider, model, api_key_enc, key_last4, updated_at },   ← 没填过 key 时没有这个字段
      prefer_own_key: false,
      answer: { language, length },                                   ← 回答偏好, 没改过时没有
      generation: { temperature, max_output_tokens }                  ← 模型参数, 没改过时没有
    }

api_key_enc 是密文 (app/core/crypto.py), 明文 key 只在内存里出现, 不落库, 不返回给前端;
前端只看得到 key_last4, 用来认出 "存的是哪一把".

读出来一次就解析成 UserSettings (带类型, 缺的字段补默认值), 上层不再碰原始字典:
提问时 "用谁的 key" 和 "回答偏好" 都来自同一次读取.
"""

from dataclasses import dataclass, field
from datetime import datetime

from app.core.db import Database, MongoDoc
from app.modules.auth.repositories.users import COLLECTION
from app.modules.settings.schemas import AnswerPreferences, GenerationSettings


@dataclass(frozen=True)
class StoredKey:
    """存着的用户 key (密文). 解密在 services/llm_access.own_key."""

    provider: str
    model: str
    api_key_enc: str
    key_last4: str
    updated_at: datetime


@dataclass(frozen=True)
class UserSettings:
    """一个用户的全部设置. 没存过 (新用户) 就是全默认值."""

    llm: StoredKey | None = None
    prefer_own_key: bool = False
    answer: AnswerPreferences = field(default_factory=AnswerPreferences)
    generation: GenerationSettings = field(default_factory=GenerationSettings)


async def get(db: Database, user_id: str) -> UserSettings:
    doc: MongoDoc = await db[COLLECTION].find_one({"_id": user_id}) or {}
    llm = doc.get("llm")
    return UserSettings(
        llm=(
            StoredKey(
                provider=llm["provider"],
                model=llm["model"],
                api_key_enc=llm["api_key_enc"],
                key_last4=llm["key_last4"],
                updated_at=llm["updated_at"],
            )
            if llm
            else None
        ),
        prefer_own_key=bool(doc.get("prefer_own_key")),
        answer=AnswerPreferences.model_validate(doc.get("answer") or {}),
        generation=GenerationSettings.model_validate(doc.get("generation") or {}),
    )


async def set_llm(
    db: Database,
    user_id: str,
    *,
    provider: str,
    model: str,
    api_key_enc: str,
    key_last4: str,
    now: datetime,
) -> None:
    await db[COLLECTION].update_one(
        {"_id": user_id},
        {
            "$set": {
                "llm": {
                    "provider": provider,
                    "model": model,
                    "api_key_enc": api_key_enc,
                    "key_last4": key_last4,
                    "updated_at": now,
                }
            }
        },
        upsert=True,
    )


async def clear_llm(db: Database, user_id: str) -> None:
    # 删 key 时把 "总是用自己的 key" 也关掉: 没有 key 了, 这个开关没有意义
    await db[COLLECTION].update_one(
        {"_id": user_id}, {"$unset": {"llm": ""}, "$set": {"prefer_own_key": False}}
    )


async def set_fields(db: Database, user_id: str, fields: MongoDoc) -> None:
    """改几个顶层字段 (prefer_own_key / answer / generation). 第一次改时创建这个用户的文档."""
    if fields:
        await db[COLLECTION].update_one({"_id": user_id}, {"$set": fields}, upsert=True)
