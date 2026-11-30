"""复习记录 (review_logs 集合): 每复习一次追加一条, 从不改. 用户级数据.

    { _id, owner_id, card_id, kb_id, doc_id,
      rating,         "again" / "hard" / "good" / "easy" (和 review_cards.last_rating 同一套叫法)
      state_before,   复习前的 FSRS 状态 {state, step, stability, difficulty};
                      新卡片是 state=1 (Learning), step=0, 另外两个是 null
      elapsed_days,   距上一次复习多少天 (小数); 这张卡的第一次 (在一轮练习里答的那次) 是 null
      reviewed_at }

为什么要单独存: review_cards 每复习一次就覆盖成最新状态, 以前每次评了几分、隔了多久都没了.
以后按每个人自己的记录优化 FSRS 参数 (py-fsrs 的 Optimizer), 要的正是这份完整历史;
这种数据事后补不回来, 所以现在先存着.

换成 py-fsrs 的 ReviewLog (Optimizer 的输入) 时:
  card_id      → 整数: Optimizer 只按它分组, 给每个 card_id (卡片 _id 的字符串) 编个号就行
  rating       → fsrs.Rating: again=1, hard=2, good=3, easy=4
  reviewed_at  → review_datetime (UTC)
  review_duration 填 None: 我们没量用户在一张卡上停了多久
state_before / elapsed_days 是 Optimizer 不要、但查问题和分析时方便的冗余 (都能从历史推出来).

一张卡的第一条只在卡片真的插进去时写 (重试时卡片已经有了, 不会再写, 见 service.add_from_round).
删文档 / 删知识库时跟着卡片一起删 (规则和 review_cards 一样): 记录离开卡片没有意义,
用户删了内容, 也不该还留着他在这些内容上的学习痕迹. 所以多存一个 doc_id, 按文档删时用.
"""

from datetime import datetime
from typing import Any

from app.core.db import Database, MongoDoc

COLLECTION = "review_logs"


async def add(
    db: Database,
    *,
    owner_id: str,
    card_id: str,
    kb_id: str,
    doc_id: str,
    rating: str,
    state_before: dict[str, Any],
    elapsed_days: float | None,
    reviewed_at: datetime,
) -> None:
    doc: MongoDoc = {
        "owner_id": owner_id,
        "card_id": card_id,
        "kb_id": kb_id,
        "doc_id": doc_id,
        "rating": rating,
        "state_before": state_before,
        "elapsed_days": elapsed_days,
        "reviewed_at": reviewed_at,
    }
    await db[COLLECTION].insert_one(doc)


async def delete_for_kb(db: Database, kb_id: str) -> None:
    await db[COLLECTION].delete_many({"kb_id": kb_id})


async def delete_for_docs(db: Database, doc_ids: list[str]) -> None:
    if doc_ids:
        await db[COLLECTION].delete_many({"doc_id": {"$in": doc_ids}})


async def ensure_indexes(db: Database) -> None:
    # 按人、按卡取一张卡的历史 (以后按人取全部记录去优化参数, 也走这个索引的前缀)
    await db[COLLECTION].create_index([("owner_id", 1), ("card_id", 1), ("reviewed_at", 1)])
    await db[COLLECTION].create_index("kb_id")
    await db[COLLECTION].create_index("doc_id")
