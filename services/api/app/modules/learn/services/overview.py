"""Learn 标签的 "看" (不推进任何一轮): 首页和文档页要的总览, 章节抽屉要的一节详情.

总览 = 这个知识库里处理好的文档 → 每份文档的节 (标题, 这个人的掌握程度) + 没做完的一轮 + 题型设置.
学习设置 (题型, 每轮题数) 每个人一份, 读写也在这里 (settings / save_settings).
节是知识库级的 (所有人一样, 索引时切好的); 掌握程度是用户级的 (从这个人的作答记录现算).
"""

import asyncio
from datetime import UTC, datetime
from pathlib import PurePath

from app.core.db import Database
from app.core.errors import SectionNotFoundError
from app.modules.documents import api as documents_api
from app.modules.documents.api import split_section_id
from app.modules.knowledge_bases.api import require_learnable
from app.modules.learn.repositories import (
    answers as learn_answers,
)
from app.modules.learn.repositories import (
    preferences as learn_preferences,
)
from app.modules.learn.repositories import (
    rounds as learn_rounds,
)
from app.modules.learn.schemas import (
    LearnDocumentView,
    LearnOverview,
    LearnPastQuestion,
    LearnSectionDetail,
    LearnSectionView,
    LearnSettings,
    LearnSettingsUpdate,
    LearnSource,
    LearnUnfinished,
)
from app.modules.learn.services.passages import DocumentPassages


async def overview(db: Database, owner_id: str, kb_id: str) -> LearnOverview:
    await require_learnable(db, owner_id, kb_id)
    source = DocumentPassages(db, owner_id)
    # 没做完的轮次只查一次: 第一个是 Continue, 全部的 id 用来算软状态. 其余几样互不依赖, 一起查
    cards = await learn_rounds.unfinished(db, owner_id, kb_id)
    sections, states, all_docs, prefs = await asyncio.gather(
        source.sections(kb_id),
        source.states(kb_id, {str(c["_id"]) for c in cards}),
        documents_api.list_by_kb(db, kb_id),
        learn_preferences.get(db, owner_id),
    )
    by_doc: dict[str, list[LearnSectionView]] = {}
    for s in sections:
        by_doc.setdefault(s.doc_id, []).append(
            LearnSectionView(
                id=s.section_id,
                title=s.title,
                state=states.get(s.section_id, "new"),
            )
        )
    # 只列处理好的文档, 按上传先后 (先传的在前, 和读书的顺序一样)
    docs = [d for d in reversed(all_docs) if d.status == "ready"]
    documents = [
        LearnDocumentView(
            id=d.id,
            title=PurePath(d.filename).stem,
            content_type=d.content_type,
            sections=by_doc[d.id],
        )
        for d in docs
        if by_doc.get(d.id)
    ]

    unfinished = None
    if cards:
        card = cards[0]
        scope = card.get("scope") or {}
        unfinished = LearnUnfinished(
            round_id=card["_id"],
            level=scope.get("level", "mixed"),
            document_id=scope.get("document_id")
            or split_section_id(scope.get("section_id") or "")[0]
            or None,
            section_id=scope.get("section_id"),
            answered=card.get("recorded", 0),
            total=card.get("total", 10),
            updated_at=card["updated_at"],
        )
    return LearnOverview(
        documents=documents, unfinished=unfinished, preference=prefs["preference"]
    )


async def settings(db: Database, owner_id: str) -> LearnSettings:
    return LearnSettings(**(await learn_preferences.get(db, owner_id)))


async def save_settings(db: Database, owner_id: str, payload: LearnSettingsUpdate) -> LearnSettings:
    saved = await learn_preferences.update(
        db,
        owner_id,
        datetime.now(UTC),
        preference=payload.preference,
        round_length=payload.round_length,
        follow_up=payload.follow_up,
    )
    return LearnSettings(**saved)


async def save_preference(
    db: Database, owner_id: str, kb_id: str, preference: learn_preferences.Preference
) -> None:
    """旧接口 (按知识库存题型): 手机 App 还在用, 现在改的是全局的学习设置."""
    await require_learnable(db, owner_id, kb_id)
    await learn_preferences.update(db, owner_id, datetime.now(UTC), preference=preference)


async def section_detail(
    db: Database, owner_id: str, kb_id: str, section_id: str
) -> LearnSectionDetail:
    await require_learnable(db, owner_id, kb_id)
    source = DocumentPassages(db, owner_id)
    title = await source.section_title(kb_id, section_id)
    if title is None:
        raise SectionNotFoundError(f"section {section_id} not found")
    past = await learn_answers.for_section(db, owner_id, kb_id, section_id)
    return LearnSectionDetail(
        id=section_id,
        title=title,
        past=[
            LearnPastQuestion(
                round_id=r["round_id"],
                prompt=r["prompt"],
                kind=r["kind"],
                right=r["right"],
                answered_at=r["answered_at"],
                explanation=r["explanation"],
                sources=[LearnSource(**s) for s in r["sources"]],
            )
            for r in past
        ],
    )
