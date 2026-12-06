"""一个用户的全部数据在哪, 注销账号时怎么删干净.
(App Store 审核指南 5.1.1(v): 能注册就要能注销, 数据要真的删掉)

平时的删除 (删文档, 删知识库) 是**软删除**, 留一段时间还能找回 (见 soft_delete.py).
注销账号不一样: 用户明确说了「我的数据都不要了」, 所以全部**硬删**,
连之前软删除、还在保留期里的也一起删.

数据按「怎么找到它」分三类:

  按用户 id 找      OWNED_BY_USER 里的集合: 字段名不统一 (owner_id / user_id / _id), 表里写清楚
  按知识库找        知识库里的文档、别人在这个知识库上练习的记录 (以前公开过的知识库会有) …
                    先查出这个人所有的知识库 id, 再按 kb_id 删
  按文档找          原始文件、索引任务、索引数据 (切块, 规范文本, 章节, 建议问题)
                    先查出这些知识库里所有的文档 id, 再按文档删

不删的 (KEPT 里写了原因): 额度计数器 (只有次数, 一天后自己过期);
模型用量账本 (llm_usage) 不删, 但抹掉是谁 (user_id 换成 DELETED_USER, kb_id 清空):
账本要留着对成本, 但不该还能认出是谁.

顺序: **先删内容, 最后删身份** (users, accounts). 没有事务, 中途崩了:
  身份还在 → 用户还能登录, 再点一次注销, 每一步都能重复执行
  反过来先删身份 → 用户登不上了, 剩下的内容没人能删, 永久残留
"""

from dataclasses import dataclass

from app.core.db import Database
from app.modules.agenda import repository as daily_plans
from app.modules.ask import repository as ask_history
from app.modules.auth.repositories import (
    access_token_usage,
    access_tokens,
    accounts,
    qr_logins,
    refresh_tokens,
    sign_in_codes,
    users,
)
from app.modules.documents import api as documents_api
from app.modules.documents.index.repositories import chunks, sections, suggestions, texts, versions
from app.modules.documents.jobs import repository as jobs
from app.modules.documents.photos import repository as photo_pages
from app.modules.documents.repositories import blobs
from app.modules.documents.repositories import documents as documents
from app.modules.knowledge_bases import repository as knowledge_bases
from app.modules.knowledge_graph import repository as graph_repo
from app.modules.learn.coding import repository as coding_exercises
from app.modules.learn.exams import repository as learn_exams
from app.modules.learn.graph.checkpoint import CHECKPOINTS, WRITES
from app.modules.learn.repositories import (
    answers as learn_answers,
)
from app.modules.learn.repositories import (
    milestones as learn_milestones,
)
from app.modules.learn.repositories import (
    preferences as learn_preferences,
)
from app.modules.learn.repositories import (
    reports as learn_reports,
)
from app.modules.learn.repositories import (
    rounds as learn_rounds,
)
from app.modules.learn.review.repositories import cards as review_cards
from app.modules.learn.review.repositories import logs as review_logs
from app.modules.learner_profile import repository as learner_profiles
from app.modules.memory import repository as memories
from app.modules.profile import repository as avatars
from app.modules.settings.repositories import (
    answer_slots,
    llm_usage,
    quota,
    star_purchases,
    star_wallets,
)

# 账本里被抹掉身份的用户: 统计成本时还在, 但看不出是谁
DELETED_USER = "deleted"

# 按用户 id 直接能找到的: (集合, 存用户 id 的字段). 删的顺序就是这里的顺序, 身份放最后
OWNED_BY_USER: tuple[tuple[str, str], ...] = (
    (ask_history.COLLECTION, "owner_id"),  # 自己在别人知识库里的提问 (自己知识库里的按 kb_id 另删)
    (learn_answers.COLLECTION, "owner_id"),
    (learn_milestones.COLLECTION, "owner_id"),  # 里程碑 (只有数字, 不删知识库时也留着: 是这个人的经历)
    (learn_preferences.COLLECTION, "owner_id"),
    (learn_reports.COLLECTION, "owner_id"),
    (learn_exams.COLLECTION, "owner_id"),  # 按样卷出的卷子
    (review_cards.COLLECTION, "owner_id"),  # 复习卡片 (FSRS)
    (review_logs.COLLECTION, "owner_id"),  # 复习记录 (每次评了几分, 什么时候)
    (coding_exercises.COLLECTION, "owner_id"),  # 编程题
    (memories.COLLECTION, "owner_id"),  # Folio 记得的事
    (memories.SETTINGS, "_id"),  # 记忆的开关
    (learner_profiles.COLLECTION, "_id"),  # 关于你 (身份和用途)
    (daily_plans.COLLECTION, "user_id"),  # 每日计划 (后台 Agent)
    (graph_repo.BUILDS, "owner_id"),  # 知识点图谱的生成记录 (概念和关系按知识库删)
    (chunks.PARENTS, "owner_id"),  # 兜底: 正常情况下按文档已经删掉了
    (chunks.CHILDREN, "owner_id"),
    (photo_pages.COLLECTION, "owner_id"),  # 拍照上传的照片 (草稿和已经放进文档的)
    (avatars.COLLECTION, "_id"),
    (answer_slots.COLLECTION, "_id"),  # 同时在出的回答占着的名额 (几分钟就过期, 顺手删掉)
    (star_wallets.COLLECTION, "_id"),  # 不过期的星星 (买的、里程碑奖励的): 注销就作废
    (star_wallets.GRANTS, "owner_id"),  # 每一笔星星的来源
    (star_purchases.COLLECTION, "owner_id"),  # App Store 买的加油包 (交易号)
    (access_token_usage.COLLECTION, "user_id"),  # 令牌的用量 (每天每个工具几次, 30 天过期)
    (access_tokens.COLLECTION, "user_id"),  # 给 MCP 用的个人访问令牌
    (knowledge_bases.MEMBERS, "user_id"),  # 添加了哪些公共知识库
    (refresh_tokens.COLLECTION, "user_id"),  # 手机 App 的登录状态: 删掉后 App 续不上令牌, 自动退出
    (sign_in_codes.COLLECTION, "user_id"),
    (accounts.COLLECTION, "user_id"),  # 登录方式 (哪个 GitHub 账号, 哪个手机号)
    (users.COLLECTION, "_id"),  # 最后: 资料和设置 (包括存的模型 API key)
)

# 按知识库找的: 这个人的知识库删了, 这些也就没有意义了 (包括别人在上面的记录)
BY_KB: tuple[str, ...] = (
    ask_history.COLLECTION,
    learn_answers.COLLECTION,
    learn_preferences.COLLECTION,
    learn_reports.COLLECTION,
    learn_exams.COLLECTION,
    review_cards.COLLECTION,
    review_logs.COLLECTION,
    coding_exercises.COLLECTION,
    memories.COLLECTION,
    graph_repo.CONCEPTS,
    graph_repo.RELATIONS,
)

# 有意不删的集合和原因 (测试会检查: 新加的集合要么在上面删, 要么在这里写原因)
KEPT: dict[str, str] = {
    quota.COLLECTION: "only counters, no content; they expire within a day",
    llm_usage.COLLECTION: "cost ledger: kept, but user_id is replaced by DELETED_USER",
    qr_logins.COLLECTION: "no user id inside (who it is lives in sign_in_codes); expire in 2 minutes",
    versions.COLLECTION: "one counter per knowledge base id, no content",
}
# 另外, 共享状态里的缓存 (app/core/kv: kv_cache 集合或 Redis) 有检索到的原文段落: 键里带主人 id 和知识库 id,
# 注销后再也不会有人用这些键去查, 最多 6 小时 (retrieval.CONTEXT_TTL) 就过期删掉, 不在这里逐条删

# 另外处理的 (按文档 id, 或者通过学习的轮次): 列在这里只是给测试对账用
HANDLED_SEPARATELY: tuple[str, ...] = (
    knowledge_bases.COLLECTION,
    documents.COLLECTION,
    blobs.BLOBS,  # 原始文件: 经 documents_api.purge_blobs 删 (走 BlobStore, 以后换存储桶也删得掉)
    jobs.COLLECTION,
    texts.COLLECTION,
    sections.COLLECTION,
    suggestions.COLLECTION,
    learn_rounds.COLLECTION,
    CHECKPOINTS,
    WRITES,
)


# 算「这个人有没有自己的内容」看的集合 (账号绑定时用: 没有内容的账号可以直接并过来).
# 设置、头像、登录方式这些不算内容; 知识库算 (包括软删除还在保留期的)
CONTENT: tuple[tuple[str, str], ...] = (
    (knowledge_bases.COLLECTION, "owner_id"),
    (ask_history.COLLECTION, "owner_id"),
    (learn_answers.COLLECTION, "owner_id"),
    (learn_reports.COLLECTION, "owner_id"),
    (learn_exams.COLLECTION, "owner_id"),
)


async def has_content(db: Database, user_id: str) -> bool:
    for collection, field in CONTENT:
        if await db[collection].count_documents({field: user_id}, limit=1):
            return True
    return False


# 一个人在**一个**知识库里留下的东西 (公共知识库「移除并删除我的记录」): (集合, 存用户 id 的字段), 都另有 kb_id.
# 知识库本身、文档、索引、图谱是大家共用的, 不动; 练习的轮次连同存档另外删 (learn_rounds.delete_in_kb)
IN_KB_BY_USER: tuple[tuple[str, str], ...] = (
    (ask_history.COLLECTION, "owner_id"),
    (learn_answers.COLLECTION, "owner_id"),
    (learn_reports.COLLECTION, "owner_id"),
    (learn_exams.COLLECTION, "owner_id"),
    (review_cards.COLLECTION, "owner_id"),
    (coding_exercises.COLLECTION, "owner_id"),
    (memories.COLLECTION, "owner_id"),  # 只删记在这个库上的; 全局的 (kb_id = null) 不动
)


async def erase_in_kb(db: Database, user_id: str, kb_id: str) -> None:
    """硬删这个人在这个知识库里的提问、练习、复习卡、报告、记忆. 可以重复执行."""
    await learn_rounds.delete_in_kb(db, user_id, kb_id)
    for coll, field in IN_KB_BY_USER:
        await db[coll].delete_many({field: user_id, "kb_id": kb_id})


@dataclass(frozen=True)
class Erased:
    """删了多少 (日志里记一笔, 测试也用它)."""

    knowledge_bases: int
    documents: int


async def erase(db: Database, user_id: str) -> Erased:
    """硬删这个用户的全部数据. 可以重复执行: 第二次什么都找不到, 也不报错."""
    # 1. 找出这个用户的知识库和里面的文档 (包括已经软删除的)
    kb_ids = [
        str(d["_id"])
        async for d in db[knowledge_bases.COLLECTION].find({"owner_id": user_id}, {"_id": 1})
    ]
    doc_oids = [
        d["_id"]
        async for d in db[documents.COLLECTION].find({"kb_id": {"$in": kb_ids}}, {"_id": 1})
    ]
    doc_ids = [str(i) for i in doc_oids]

    # 2. 文档的派生数据和学习记录 (轮次连同存档一起删: 存档里有原文片段)
    await chunks.delete_by_docs(db, doc_ids)
    await texts.delete_by_docs(db, doc_ids)
    await sections.delete_by_docs(db, doc_ids)
    await suggestions.delete_by_docs(db, doc_ids)
    await learn_rounds.delete_for_user(db, user_id, kb_ids)
    for coll in BY_KB:
        await db[coll].delete_many({"kb_id": {"$in": kb_ids}})

    # 3. 文档本身: 任务, 原始文件, 元数据; 然后是知识库
    await db[jobs.COLLECTION].delete_many({"doc_id": {"$in": doc_ids}})
    await documents_api.purge_blobs(db, doc_ids)
    await db[documents.COLLECTION].delete_many({"_id": {"$in": doc_oids}})
    await db[knowledge_bases.COLLECTION].delete_many({"owner_id": user_id})
    # 别人分享给这个人的知识库: 从读者名单里去掉他 (分享链接, knowledge_bases/repository.py)
    await knowledge_bases.leave_all(db, user_id)

    # 4. 账本抹掉身份
    await db[llm_usage.COLLECTION].update_many(
        {"user_id": user_id}, {"$set": {"user_id": DELETED_USER, "kb_id": None}}
    )

    # 5. 按用户 id 的, 身份在最后
    for coll, field in OWNED_BY_USER:
        await db[coll].delete_many({field: user_id})

    return Erased(knowledge_bases=len(kb_ids), documents=len(doc_ids))
