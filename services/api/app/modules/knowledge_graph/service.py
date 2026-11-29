"""生成和读取知识点图谱 (GraphRAG). 第二版设计见 docs/ideas/rag/concept-map-v2.md, 通用知识 docs/learning/rag/graphrag.md.

生成 (主人点「生成知识点图谱」, 在后台跑, 页面轮询状态): 流程在 pipeline.py (LangGraph)

    各节原文 ─▶ 抽取 (分批, 每批一次模型) ─▶ 合并同名 ─▶ 整理 (一次模型: 中心主题、同义合并、分团 + 主干、
               团间关系) ─▶ 检查 ⇄ 修正 (最多两轮) ─▶ 落成一张连通的关系网 ─▶ 整份替换写库
    整理失败 → 退回第一版: 标签传播分组 + 最大的几组各写标题和摘要 (_summaries), 没有中心

读取: 页面画图用全部; 智能体用两个工具 (modules/tools/knowledge_graph.py): 列出主题 (各团的标题和摘要)、
查一个概念的关系 (邻居 + 关系类型 + 依据的那一节).

提示词在 prompts.py, 分批和合并在 merge.py, 整理方案的检查和落地在 organize.py (都是纯函数).

成本控制: 只有主人能生成; 最多 MAX_SECTIONS 节, 每批约 merge.BATCH_CHARS 字; 整理 1 次 + 修正最多 2 次;
两次生成至少隔 REBUILD_AFTER. 用平台的模型, 记在后台用量里.
"""

import asyncio
import hashlib
import json
from collections import defaultdict
from datetime import UTC, datetime, timedelta
from typing import Any

from app.core import kv, tracing
from app.core.config import get_settings
from app.core.db import Database
from app.core.errors import (
    DomainError,
    GraphBuildingError,
    LLMNotConfiguredError,
    LLMUnavailableError,
)
from app.core.logs import LogEvent, log_event
from app.llm import LLMGateway, gate
from app.llm.structured import UsageHook, ask_json
from app.modules.documents import api as documents
from app.modules.knowledge_bases.api import require_owned, require_readable
from app.modules.knowledge_graph import pipeline, prompts
from app.modules.knowledge_graph import repository as repo
from app.modules.knowledge_graph.schemas import (
    GraphCommunity,
    GraphConcept,
    GraphDocument,
    GraphMention,
    GraphRelation,
    KnowledgeGraph,
)
from app.modules.knowledge_graph.shapes import Concept, Concepts, Relation, SectionInput
from app.modules.settings import api as llm_access

MAX_SECTIONS = 60
SECTION_MAX_CHARS = 2500
MAX_SUMMARIES = 8
REBUILD_AFTER = timedelta(minutes=10)
# 平台忙时等多久再试 (秒), 依次; 都不行就算这一次调用失败
BUSY_WAITS = (10, 30)
STALE_BUILD = timedelta(minutes=20)  # 「生成中」超过这么久还没完 (进程重启了): 当作失败, 可以重来

_tasks: set[asyncio.Task[None]] = set()  # 正在后台生成的 (测试里等它们跑完)


# ----------------------------------------------------------------------------- 读


async def get_graph(db: Database, user_id: str, kb_id: str) -> KnowledgeGraph:
    await require_readable(db, user_id, kb_id)
    build = await repo.get_build(db, kb_id)
    if build is None:
        return KnowledgeGraph(status="none")
    status = build["status"]
    if status == "building" and _stale(build):
        status = "failed"
    concepts = await repo.concepts(db, kb_id)
    rels = await repo.relations(db, kb_id)
    return KnowledgeGraph(
        status=status,
        error=build.get("error") if status == "failed" else None,
        built_at=build.get("built_at"),
        progress=build.get("progress") if status == "building" else None,
        topic=build.get("topic"),
        documents=[
            GraphDocument(id=d.id, name=d.filename)
            for d in await documents.list_by_kb(db, kb_id)
            if d.status == "ready"
        ],
        concepts=[
            GraphConcept(
                id=c["key"],
                name=c["name"],
                description=c["description"],
                community=c["community"],
                hub=c.get("hub", False),
                degree=c["degree"],
                mentions=[GraphMention(**m) for m in c["mentions"]],
            )
            for c in sorted(concepts, key=lambda c: (-c["degree"], c["key"]))
        ],
        relations=[GraphRelation(**r) for r in rels],
        communities=[GraphCommunity(**c) for c in build.get("communities", [])],
    )


def _stale(build: dict[str, Any]) -> bool:
    started = repo.started_at(build)
    if started is None:
        return True
    started = started if started.tzinfo else started.replace(tzinfo=UTC)
    return datetime.now(UTC) - started > STALE_BUILD


# ----------------------------------------------------------------------------- 生成


async def start_build(
    db: Database, gateway: LLMGateway | None, owner_id: str, kb_id: str
) -> KnowledgeGraph:
    """开始生成 (后台跑), 马上返回「生成中」. 正在生成、刚生成过: 不重复开."""
    await require_owned(db, owner_id, kb_id)
    if gateway is None:
        raise LLMNotConfiguredError("the concept map needs the platform model")
    # 生成一次图谱要调几十次平台模型: 今天的平台预算用完了就不开始 (熔断, settings/services/platform_budget.py)
    await llm_access.ensure_platform_budget(db)
    build = await repo.get_build(db, kb_id)
    now = datetime.now(UTC)
    if build and build["status"] == "building" and not _stale(build):
        raise GraphBuildingError("the concept map is already being built")
    built = (build or {}).get("built_at")
    if built and now - (built if built.tzinfo else built.replace(tzinfo=UTC)) < REBUILD_AFTER:
        raise GraphBuildingError("the concept map was just built; try again in a few minutes")
    await repo.set_build(
        db,
        kb_id,
        {
            "owner_id": owner_id,
            "status": "building",
            "error": None,
            "started_at": now,
            "progress": None,
        },
    )
    task = asyncio.create_task(_build_safely(db, gateway, owner_id, kb_id))
    _tasks.add(task)
    task.add_done_callback(_tasks.discard)
    return await get_graph(db, owner_id, kb_id)


async def _build_safely(db: Database, gateway: LLMGateway, owner_id: str, kb_id: str) -> None:
    try:
        with gate.background():  # 没人在页面上等每一步: 在全局模型闸门里排在用户的请求后面
            await build(db, gateway, owner_id, kb_id)
    except Exception as e:
        log_event(LogEvent.GRAPH_BUILD_FAILED, exc_info=True, kb=kb_id)
        await repo.set_build(db, kb_id, {"status": "failed", "error": str(e)[:300]})


async def load_sections(db: Database, kb_id: str) -> list[SectionInput]:
    """各节原文 (处理完成的文档), 最多 MAX_SECTIONS 节, 每节最多 SECTION_MAX_CHARS 字.
    评测 (eval/graph/run.py) 也用它把一个知识库的输入存成快照."""
    out: list[SectionInput] = []
    for s in await documents.section_texts(db, kb_id, max_chars=SECTION_MAX_CHARS):
        if len(s.text) < 40:
            continue
        out.append(
            {
                "doc_id": s.doc_id,
                "section_id": s.section_id,
                "title": s.title,
                "text": s.text,
                # 这一节在全文里从第几个字开始 (去掉开头空白后): 证据引用换算成全文位置, 点了能在原文里标亮
                "char_start": s.text_start,
            }
        )
        if len(out) >= MAX_SECTIONS:
            break
    return out


@tracing.traced("graph.build")
async def build(db: Database, gateway: LLMGateway, owner_id: str, kb_id: str) -> None:
    kb = await require_owned(db, owner_id, kb_id)
    sections = await load_sections(db, kb_id)
    usage = llm_access.platform_usage(db, owner_id, kb_id)
    titles = [d.filename for d in await documents.list_by_kb(db, kb_id) if d.status == "ready"]

    ask = asker(gateway, usage)

    async def progress(done: int, total: int) -> None:
        await repo.set_build(db, kb_id, {"progress": f"{done} / {total}"})

    graph = pipeline.build_graph(ask=ask, progress=progress, extract_ask=remembering(ask))
    state = await graph.ainvoke(
        {
            "kb_name": kb.name,
            "kb_description": kb.description or "",
            "doc_titles": titles,
            "sections": sections,
        }
    )
    concepts, relations = state["concepts"], state["relations"]
    if state["organized"]:
        communities = state["clusters"]
    else:
        communities = await _summaries(gateway, usage, concepts, relations)
    await repo.replace_graph(db, kb_id, list(concepts.values()), relations)
    await repo.set_build(
        db,
        kb_id,
        {
            "status": "ready",
            "built_at": datetime.now(UTC),
            "progress": None,
            "topic": state.get("topic") or None,
            "communities": communities,
        },
    )


async def _summaries(
    gateway: LLMGateway,
    usage: UsageHook,
    concepts: Concepts,
    relations: list[Relation],
) -> list[dict[str, Any]]:
    """最大的几组 (至少 2 个概念) 各写一个标题和摘要. 写不出来的组用最核心的概念名当标题."""
    members: dict[int, list[Concept]] = defaultdict(list)
    for c in concepts.values():
        if c["community"] >= 0:
            members[c["community"]].append(c)
    out = []
    for gid in sorted(members)[:MAX_SUMMARIES]:
        group = sorted(members[gid], key=lambda c: -c["degree"])
        if len(group) < 2:
            continue
        keys = {c["key"] for c in group}
        names = {c["key"]: c["name"] for c in group}
        lines = [f"- {c['name']}: {c['description']}" for c in group[:20]]
        lines += [
            f"- {names[r['source']]} {r['type']} {names[r['target']]}"
            for r in relations
            if r["source"] in keys and r["target"] in keys
        ][:30]
        title, summary = group[0]["name"], ""
        try:
            data = await ask_json(
                gateway, usage, prompts.SUMMARY_SYSTEM, "\n".join(lines), 400, step="graph"
            )
            if isinstance(data, dict):
                title = str(data.get("title") or title).strip()[:80]
                summary = str(data.get("summary") or "").strip()[:600]
        except DomainError as e:
            log_event(LogEvent.GRAPH_BUILD_FAILED, error=str(e))
        out.append({"id": gid, "title": title, "summary": summary, "size": len(group)})
    return out


async def wait_for_builds() -> None:
    """等后台的生成跑完 (测试用)."""
    if _tasks:
        await asyncio.gather(*list(_tasks), return_exceptions=True)


def remembering(ask: pipeline.AskJson) -> pipeline.AskJson:
    """抽取那一步的结果按 "这一批原文" 存进共享缓存 (app/core/kv): 加了一份文档重建图谱时,
    没变的那些批直接用上次的结果, 不再调模型. 图谱是最费 token 的后台任务之一, 重建时大部分批都没变.

    键 = (服务商, 模型, 提示词, 这一批的原文, 最多几个 token) 的指纹: 任何一样变了 (改了提示词、换了模型、
    这一节的原文改了) 键就变了, 不会用到过期的结果, 也就不用 "删缓存". 只存成功的 (None 是这批失败了, 下次再试).
    批是按章节顺序装的 (merge.batches): 新文档排在后面时前面的批不变; 插在中间时它后面的批会错开, 那几批重新抽.
    """
    s = get_settings()
    if s.graph_extract_cache_seconds <= 0:
        return ask

    async def ask_or_recall(system: str, message: str, max_tokens: int) -> Any:
        raw = json.dumps([s.llm_provider, s.llm_model, system, message, max_tokens], ensure_ascii=False)
        cache_key = "graph:extract:" + hashlib.sha256(raw.encode()).hexdigest()
        hit = await kv.cached_get(cache_key)
        if hit is not None:
            return json.loads(hit)
        data = await ask(system, message, max_tokens)
        if data is not None:
            await kv.cached_set(
                cache_key, json.dumps(data, ensure_ascii=False).encode(), s.graph_extract_cache_seconds
            )
        return data

    return ask_or_recall


def asker(gateway: LLMGateway, usage: UsageHook) -> pipeline.AskJson:
    """生成图谱时调模型: 失败不抛出 (返回 None, 流程照常往下); 平台忙就等一会儿再试.
    评测 (eval/graph/run.py) 在它外面再包一层缓存."""

    async def ask(system: str, message: str, max_tokens: int) -> Any:
        # 平台忙 (429 限流 / 5xx 过载) 是暂时的: 等一会儿再试 (SDK 自己的重试是紧挨着的, 限流时也一起失败).
        # 生成是后台任务, 多等几十秒没关系; 丢一批的代价大: 找出处那一步丢一批, 那几条联系就整条不画了
        for wait in (*BUSY_WAITS, None):
            try:
                return await ask_json(gateway, usage, system, message, max_tokens, step="graph")
            except LLMUnavailableError as e:
                if wait is None:
                    log_event(LogEvent.GRAPH_BUILD_FAILED, error=str(e))
                    return None
                await asyncio.sleep(wait)
            except DomainError as e:  # 一次调用失败: 这一步没有结果, 流程照常往下 (抽取少一批 / 整理退回第一版)
                log_event(LogEvent.GRAPH_BUILD_FAILED, error=str(e))
                return None

    return ask
