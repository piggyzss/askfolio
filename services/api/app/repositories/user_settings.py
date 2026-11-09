"""用户设置的数据访问层: 每个用户一份文档, _id 就是用户 id.

    {
      _id: "github:1",
      llm: { provider, model, api_key_enc, key_last4, updated_at },   ← 没填过 key 时没有这个字段
      prefer_own_key: false,
      answer: { language, length },                                   ← 回答偏好, 没改过时没有
      generation: { temperature, max_output_tokens }                  ← 模型参数, 没改过时没有
    }

api_key_enc 是密文 (app/crypto.py), 明文 key 只在内存里出现, 不落库, 不返回给前端;
前端只看得到 key_last4, 用来认出 "存的是哪一把".
"""

from datetime import datetime

from app.db import Database, MongoDoc

COLLECTION = "user_settings"


async def get(db: Database, user_id: str) -> MongoDoc | None:
    return await db[COLLECTION].find_one({"_id": user_id})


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
