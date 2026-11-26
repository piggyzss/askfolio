"""按样卷出题: 读格式 → 出卷 → 交卷判分 (docs/ideas/learn/exam-from-sample.md).

    样卷 (知识库里的一份文档) ──blueprint──► 蓝图 ──用户确认 / 修改──► create
                                                                     │ 每部分挑几节原文, 各部分并发出题
                                                                     ▼
                                                    一套卷子 (exams 集合) ──计时作答──► submit
                                                                     │ 客观题程序判, 简答题一次调用批完
                                                                     ▼
                                                              分项得分 + 每题解析和出处

花谁的钱 (和一轮练习同一套规则, settings/services/llm_access.py):
  - 读格式: 不扣次数 (只是一次小调用), 但照样记用量; 有平台的 key 用平台的, 否则用用户自己的.
  - 出卷:   扣一次「学习」的免费次数 (和开一轮练习一样), 这次选定的那一方之后批改也用它.
  - 批改:   不再扣次数.

判分在 grading.py, 挑原文在 material.py (都是纯函数).

第一版的取舍 (文档里有完整的说明):
  - 出卷不用 LangGraph: 就是「几部分并发各调一次模型」, 没有等待作答的中途状态, 一个 asyncio.gather 就够.
  - 原文按「节」挑 (索引时切好的章节), 随机挑, 不看难度.
"""

import asyncio
import random
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any
from uuid import uuid4

from app.core.db import Database, MongoDoc
from app.core.errors import ExamNotFoundError, ExamSubmittedError, NothingToLearnError
from app.llm import GatewayFactory, LLMGateway
from app.llm.types import Completion
from app.modules.documents import api as documents
from app.modules.knowledge_bases.api import require_readable
from app.modules.learn.exams import grading, material
from app.modules.learn.exams import repository as exams
from app.modules.learn.exams.material import Passage
from app.modules.learn.exams.schemas import (
    Exam,
    ExamBlueprint,
    ExamBlueprintRequest,
    ExamCreate,
    ExamPartResult,
    ExamPartView,
    ExamQuestionResult,
    ExamQuestionView,
    ExamResult,
    ExamSubmit,
    ExamSummary,
)
from app.modules.learn.exams.writer import DemoExamWriter, ExamWriter, Grade, LLMExamWriter
from app.modules.learn.schemas import (
    LearnSource,
)
from app.modules.settings import api as llm_access


@dataclass(frozen=True)
class ExamDeps:
    """出卷要用到的外部东西 (路由里从 Learning 拿, 和一轮练习同一份)."""

    platform: LLMGateway | None
    factory: GatewayFactory
    demo: bool = False


class _Usage:
    """每次调模型记一条用量 (和问答、练习记在同一个集合), 数一下调了几次 (没调过模型才退次数)."""

    def __init__(self, db: Database, user_id: str, kb_id: str, lease: llm_access.Lease) -> None:
        self.calls = 0
        self._args = (db, user_id, kb_id, lease)

    async def __call__(self, completion: Completion) -> None:
        self.calls += 1
        db, user_id, kb_id, lease = self._args
        await llm_access.record_usage(
            db,
            user_id=user_id,
            kb_id=kb_id,
            source=lease.source,
            provider=lease.provider,
            completion=completion,
            now=datetime.now(UTC),
        )


async def _writer_without_charge(
    db: Database, deps: ExamDeps, owner_id: str, kb_id: str, source: str | None = None
) -> ExamWriter:
    """不扣次数的调用 (读格式、批改) 用的模型. source 给了就用那一方 (出卷时选定的), 否则平台优先."""
    if deps.demo:
        return DemoExamWriter()
    stored = await llm_access.get_user_settings(db, owner_id)
    chosen = source or ("platform" if deps.platform is not None else "user")
    lease = llm_access.lease_for_round(chosen, deps.platform, deps.factory, stored)  # type: ignore[arg-type]
    return LLMExamWriter(lease.gateway, _Usage(db, owner_id, kb_id, lease))


# ----------------------------------------------------------------------------- 读格式


async def read_blueprint(
    db: Database, deps: ExamDeps, owner_id: str, kb_id: str, payload: ExamBlueprintRequest
) -> ExamBlueprint:
    await require_readable(db, owner_id, kb_id)
    ready = {d.id for d in await documents.list_by_kb(db, kb_id) if d.status == "ready"}
    parsed = (
        await documents.get_text(db, payload.sample_doc_id)
        if payload.sample_doc_id in ready
        else None
    )
    if parsed is None or not parsed.text.strip():
        raise NothingToLearnError("the sample paper isn't a ready document in this knowledge base")
    writer = await _writer_without_charge(db, deps, owner_id, kb_id)
    return await writer.blueprint(parsed.text, payload.locale)


# ----------------------------------------------------------------------------- 出卷


async def _material(
    db: Database, kb_id: str, doc_ids: list[str] | None, exclude: str | None
) -> list[Passage]:
    """能拿来出题的原文: 选定文档 (默认全部) 里已经处理好的, 按节切开; 样卷本身除外."""
    docs = {d.id: d.filename for d in await documents.list_by_kb(db, kb_id) if d.status == "ready"}
    wanted = {i for i in (doc_ids or docs) if i in docs and i != exclude}
    texts: dict[str, str] = {}
    out = []
    for row in await documents.list_sections(db, kb_id):
        doc_id = row["doc_id"]
        if doc_id not in wanted:
            continue
        if doc_id not in texts:
            parsed = await documents.get_text(db, doc_id)
            texts[doc_id] = parsed.text if parsed else ""
        start, end = int(row["char_start"]), int(row["char_end"])
        end = min(end, start + material.PASSAGE_MAX_CHARS)
        text = texts[doc_id][start:end].strip()
        if len(text) >= material.MIN_PASSAGE_CHARS:
            out.append(
                Passage(doc_id, docs[doc_id], str(row.get("title") or ""), start, end, text)
            )
    return out


async def create(
    db: Database, deps: ExamDeps, owner_id: str, kb_id: str, payload: ExamCreate
) -> Exam:
    await require_readable(db, owner_id, kb_id)
    pool = await _material(db, kb_id, payload.doc_ids, payload.exclude_doc_id)
    if not pool:
        raise NothingToLearnError("no ready documents to write the exam from")

    now = datetime.now(UTC)
    if deps.demo:
        writer: ExamWriter = DemoExamWriter()
        source, usage = "platform", None
    else:
        stored = await llm_access.get_user_settings(db, owner_id)
        lease = await llm_access.acquire(
            db, deps.platform, deps.factory, owner_id, stored, now, purpose="learn"
        )
        usage = _Usage(db, owner_id, kb_id, lease)
        writer, source = LLMExamWriter(lease.gateway, usage), lease.source

    exam_id = f"exm_{uuid4().hex[:16]}"
    parts = payload.blueprint.parts
    picks = material.pick(pool, [p.count for p in parts], random.Random(exam_id))
    try:
        written = await asyncio.gather(
            *(
                writer.part(part, [p.text for p in chosen])
                for part, chosen in zip(parts, picks, strict=True)
            )
        )
    except BaseException:
        # 和开一轮练习一样: 还没调过模型 (配置问题) 才退次数; 模型花了钱的不退
        if usage is not None and usage.calls == 0:
            await llm_access.refund(db, lease)
        raise

    doc: MongoDoc = {
        "_id": exam_id,
        "owner_id": owner_id,
        "kb_id": kb_id,
        "title": payload.blueprint.title,
        "minutes": payload.blueprint.minutes,
        "locale": payload.locale,
        "llm_source": source,
        "parts": [
            {
                "title": part.title,
                "kind": part.kind,
                "points": part.points,
                "instructions": part.instructions,
                "questions": [
                    {
                        "id": f"q{pi + 1}_{qi + 1}",
                        "prompt": q.prompt,
                        "options": q.options,
                        "answer": q.answer,
                        "accept": list(q.accept),
                        "explanation": q.explanation,
                        "source": material.source_of(chosen[q.passage]),
                    }
                    for qi, q in enumerate(questions)
                ],
            }
            for pi, (part, chosen, questions) in enumerate(zip(parts, picks, written, strict=True))
        ],
        "created_at": now,
        "submitted_at": None,
        "answers": {},
        "result": None,
    }
    await exams.insert(db, doc)
    return view(doc)


# ----------------------------------------------------------------------------- 交卷


async def submit(
    db: Database, deps: ExamDeps, owner_id: str, exam_id: str, payload: ExamSubmit
) -> Exam:
    doc = await exams.get_owned(db, owner_id, exam_id)
    if doc is None:
        raise ExamNotFoundError("exam not found")
    if doc["submitted_at"] is not None:
        raise ExamSubmittedError("this exam was already submitted")
    answers = {k: v[:5000] for k, v in payload.answers.items()}
    await exams.save_answers(db, exam_id, answers)

    # 简答题: 有作答的一次调用批完; 没作答的直接 0 分, 不花钱
    open_items = grading.short_answer_items(doc["parts"], answers)
    grades: dict[str, Grade] = {}
    if open_items:
        writer = await _writer_without_charge(
            db, deps, owner_id, doc["kb_id"], source=doc["llm_source"]
        )
        grades = await writer.grade(open_items, doc.get("locale", "en"))

    result = grading.score_paper(doc["parts"], answers, grades)
    if not await exams.finish(db, exam_id, result, datetime.now(UTC)):
        raise ExamSubmittedError("this exam was already submitted")
    return await get(db, owner_id, exam_id)


# ----------------------------------------------------------------------------- 读


async def get(db: Database, owner_id: str, exam_id: str) -> Exam:
    doc = await exams.get_owned(db, owner_id, exam_id)
    if doc is None:
        raise ExamNotFoundError("exam not found")
    return view(doc)


async def list_for_kb(db: Database, owner_id: str, kb_id: str) -> list[ExamSummary]:
    await require_readable(db, owner_id, kb_id)
    return [
        ExamSummary(
            id=d["_id"],
            title=d["title"],
            created_at=d["created_at"],
            score=(d.get("result") or {}).get("score"),
            max_score=sum(p["points"] * len(p["questions"]) for p in d["parts"]),
        )
        for d in await exams.list_for_kb(db, owner_id, kb_id)
    ]


def view(doc: dict[str, Any]) -> Exam:
    """给前端的卷子: 没交卷时只有题面 (没有答案); 交了卷带上判分结果 (里面有标准答案和解析)."""
    result = doc.get("result")
    return Exam(
        id=doc["_id"],
        kb_id=doc["kb_id"],
        title=doc["title"],
        minutes=doc["minutes"],
        created_at=doc["created_at"],
        submitted_at=doc.get("submitted_at"),
        parts=[
            ExamPartView(
                title=p["title"],
                kind=p["kind"],
                points=p["points"],
                instructions=p["instructions"],
                questions=[
                    ExamQuestionView(id=q["id"], prompt=q["prompt"], options=q.get("options"))
                    for q in p["questions"]
                ],
            )
            for p in doc["parts"]
        ],
        result=ExamResult(
            score=result["score"],
            max_score=result["max_score"],
            parts=[ExamPartResult(**p) for p in result["parts"]],
            questions=[
                ExamQuestionResult(
                    **{**q, "source": LearnSource(**q["source"]) if q.get("source") else None}
                )
                for q in result["questions"]
            ],
        )
        if result
        else None,
    )
