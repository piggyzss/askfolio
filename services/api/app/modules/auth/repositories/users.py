"""用户: 每人一份文档, _id 就是用户 id (所有数据的 owner_id 都是它).

    {
      _id: "github:1" | "u_3f9c2a7d1b4e8a60",
      name: "Ada" | null,            ← GitHub / Google 登录时带来 (每次登录刷新); 手机号用户没有
      image: "https://..." | null,   ← 头像地址, 同上
      phone_last4: "8000",           ← 只有手机号用户有: 没名字时界面显示 "用户 8000"
      nickname: "小明" | null,        ← 用户自己设的昵称 (设置页). 有它就显示它, 不显示 name
      avatar: {kind: "upload", version: 3} | null
                                     ← 用户自己设的头像. 有它就显示它, 不显示 image.
                                       上传的图片在 user_avatars 集合
      last_active_at: datetime       ← 最近一次用的那天 (每天最多记一次, mark_active). 以后清理长期不用的用户靠它
                                       (docs/ideas/engineering/storage-limits.md)
      app_since: datetime            ← 第一次在手机 App 里登录的时间. 有它 = 「App 用户」(买过 App),
                                       网页版的 Learn 只开给 App 用户 (docs/ideas/account/app-unlock-qr-login.md)
      ai_consent: {version, at}     ← 用 AI 之前同意过的说明版本 (手机和网页共用, 2026-12-02)
      created_at, updated_at,
      llm, prefer_own_key, answer, generation   ← 用户设置, 读写在 user_settings.py
    }

name / image 是登录方式带来的 (每次登录刷新), nickname / avatar 是用户自己设的 (不会被登录覆盖).
界面上显示的是 "有效" 的那个: 自己设过就用自己设的 (见 Profile).

"这个人是谁" 和 "他怎么登录" 分开存: 登录方式在 accounts 集合 (accounts.py),
一个用户以后可以挂好几种登录方式 (账号绑定).

不存邮箱和完整手机号: 用不上的个人信息不落库. 完整手机号只在 accounts 里 (登录时要靠它找人).

用户 id 的格式:
  - GitHub / Google 用户: "github:1" 这种. 接手机号登录之前, id 就是这样拼的,
    已有的数据都挂在它下面, 所以保持不变, 不用迁移任何数据
  - 手机号用户: "u_" + 随机串. 不用手机号拼 id: id 会出现在每条数据的 owner_id, 请求头, 日志里
"""

from dataclasses import dataclass
from datetime import datetime
from typing import Any

from pymongo import ReturnDocument

from app.core.db import Database

COLLECTION = "users"


@dataclass(frozen=True)
class Profile:
    """界面上显示的用户资料: 自己设过的优先, 没设过用登录方式带来的."""

    id: str
    name: str | None  # 有效的名字: nickname → 第三方的 name
    avatar: dict[str, Any] | None  # 有效的头像: 自己设的 → 第三方的图片地址 {kind: "url"} → 没有
    phone_last4: str | None
    nickname: str | None  # 自己设的昵称 (设置页要知道 "是不是自己改过")
    provider_name: str | None  # 第三方带来的名字 (清空昵称后恢复成它)
    provider_image: str | None


def to_profile(doc: dict[str, Any]) -> Profile:
    provider = {"kind": "url", "url": doc["image"]} if doc.get("image") else None
    avatar = doc.get("avatar") or provider
    return Profile(
        id=str(doc["_id"]),
        name=doc.get("nickname") or doc.get("name"),
        avatar=avatar,
        phone_last4=doc.get("phone_last4"),
        nickname=doc.get("nickname"),
        provider_name=doc.get("name"),
        provider_image=doc.get("image"),
    )


async def save_oauth_profile(
    db: Database, user_id: str, *, name: str | None, image: str | None, now: datetime
) -> Profile:
    """GitHub / Google 登录: 第三方的名字和头像每次登录刷新 (用户在那边改了, 这边跟着变).
    自己设的昵称和头像存在另外的字段, 不受影响."""
    doc = await db[COLLECTION].find_one_and_update(
        {"_id": user_id},
        {
            "$set": {"name": name, "image": image, "updated_at": now},
            "$setOnInsert": {"created_at": now},
        },
        upsert=True,
        return_document=ReturnDocument.AFTER,
    )
    assert doc is not None
    return to_profile(doc)


async def ensure_phone_user(
    db: Database, user_id: str, *, phone_last4: str, now: datetime
) -> Profile:
    """手机号登录: 第一次登录时建文档 (没有名字和头像, 先用尾号). 之后登录不改资料."""
    doc = await db[COLLECTION].find_one_and_update(
        {"_id": user_id},
        {
            "$setOnInsert": {
                "name": None,
                "image": None,
                "phone_last4": phone_last4,
                "created_at": now,
                "updated_at": now,
            }
        },
        upsert=True,
        return_document=ReturnDocument.AFTER,
    )
    assert doc is not None  # upsert + 返回更新后的文档: 一定有
    return to_profile(doc)


async def ensure_apple_user(
    db: Database, user_id: str, *, name: str | None, now: datetime
) -> Profile:
    """Apple 登录: 第一次登录时建文档. Apple 只在第一次授权时给名字 (之后 App 拿不到),
    所以名字只在 "还没有名字" 时写入, 之后登录传 None 也不会把它清掉. 没有头像."""
    await db[COLLECTION].update_one(
        {"_id": user_id},
        {"$setOnInsert": {"name": None, "image": None, "created_at": now, "updated_at": now}},
        upsert=True,
    )
    if name:
        await db[COLLECTION].update_one(
            {"_id": user_id, "name": None}, {"$set": {"name": name, "updated_at": now}}
        )
    doc = await db[COLLECTION].find_one({"_id": user_id})
    assert doc is not None
    return to_profile(doc)


async def get_profile(db: Database, user_id: str) -> Profile | None:
    doc = await db[COLLECTION].find_one(
        {"_id": user_id}, {"name": 1, "image": 1, "phone_last4": 1, "nickname": 1, "avatar": 1}
    )
    return to_profile(doc) if doc else None


async def mark_active(db: Database, user_id: str, now: datetime) -> None:
    """记下这个人今天用过. 当天已经记过就不改 (条件里带 "早于今天"), 一天最多写一次."""
    today = now.replace(hour=0, minute=0, second=0, microsecond=0)
    await db[COLLECTION].update_one(
        {
            "_id": user_id,
            "$or": [{"last_active_at": {"$exists": False}}, {"last_active_at": {"$lt": today}}],
        },
        {"$set": {"last_active_at": now}},
    )


async def mark_app_user(db: Database, user_id: str, now: datetime) -> None:
    """在手机 App 里登录 (或续期) 时调: 第一次就记下时间, 之后不再改. 重复执行没影响."""
    await db[COLLECTION].update_one(
        {"_id": user_id, "app_since": {"$exists": False}}, {"$set": {"app_since": now}}
    )


async def is_app_user(db: Database, user_id: str) -> bool:
    return await db[COLLECTION].count_documents(
        {"_id": user_id, "app_since": {"$exists": True}}, limit=1
    ) > 0


async def set_nickname(db: Database, user_id: str, nickname: str | None, now: datetime) -> None:
    await db[COLLECTION].update_one(
        {"_id": user_id}, {"$set": {"nickname": nickname, "updated_at": now}}
    )


async def set_avatar(
    db: Database, user_id: str, avatar: dict[str, Any] | None, now: datetime
) -> None:
    await db[COLLECTION].update_one(
        {"_id": user_id}, {"$set": {"avatar": avatar, "updated_at": now}}
    )


async def get_ai_consent(db: Database, user_id: str) -> str | None:
    """用 AI 之前同意过的说明版本 (None = 还没同意过). 见 profile/service.py 的 AI 使用同意."""
    doc = await db[COLLECTION].find_one({"_id": user_id}, {"ai_consent": 1})
    consent = (doc or {}).get("ai_consent") or {}
    version = consent.get("version")
    return version if isinstance(version, str) else None


async def set_ai_consent(db: Database, user_id: str, version: str, now: datetime) -> None:
    await db[COLLECTION].update_one(
        {"_id": user_id}, {"$set": {"ai_consent": {"version": version, "at": now}, "updated_at": now}}
    )
