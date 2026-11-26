"""生成和读取知识点图谱 (GraphRAG). 设计见 docs/ideas/agent/learner-agent.md 第 4 项, 通用知识 docs/learning/graphrag.md.

生成 (主人点「生成知识点图谱」, 在后台跑, 页面轮询状态):

    各节原文 ──分批──▶ ① 抽取: 每批调一次模型, 抽出概念 (名字 + 一句解释 + 出现在哪几节)
                              和关系 (source → target, 五种类型, 依据哪一节)
                  ──▶ ② 合并: 同名概念 (规范化后) 合成一个; 关系两头都要是认识的概念, 去重
                  ──▶ ③ 分组: 标签传播把联系紧密的概念分成几组 (communities.py)
                  ──▶ ④ 摘要: 最大的几组各调一次模型, 写一个标题和一段摘要
                  ──▶ 整份替换写库

读取: 页面画图用全部; 智能体用两个工具 (modules/tools/knowledge_graph.py): 列出主题 (组的标题和摘要)、
查一个概念的关系 (邻居 + 关系类型 + 依据的那一节).

提示词在 prompts.py, 分批和合并 (纯函数) 在 merge.py, 分组在 communities.py.

成本控制: 只有主人能生成; 最多 MAX_SECTIONS 节, 每批约 merge.BATCH_CHARS 字; 最多给 MAX_SUMMARIES 组写摘要;
两次生成至少隔 REBUILD_AFTER. 用平台的模型, 记在后台用量里.
"""

import asyncio
from collections import defaultdict
from datetime import UTC, datetime, timedelta
from typing import Any

from app.core import tracing
from app.core.db import Database
from app.core.errors import DomainError, GraphBuildingError, LLMNotConfiguredError
from app.core.logs import LogEvent, log_event
from app.llm import LLMGateway
from app.llm.structured import UsageHook, ask_json
from app.modules.documents import api as documents
from app.modules.knowledge_bases.api import require_owned, require_readable
from app.modules.knowledge_graph import merge, prompts
from app.modules.knowledge_graph import repository as repo
from app.modules.knowledge_graph.communities import label_propagation
from app.modules.knowledge_graph.schemas import (
    GraphCommunity,
    GraphConcept,
    GraphMention,
    GraphRelation,
    KnowledgeGraph,
)
from app.modules.settings import api as llm_access

MAX_SECTIONS = 60
SECTION_MAX_CHARS = 2500
MAX_SUMMARIES = 8
PARALLEL = 3
REBUILD_AFTER = timedelta(minutes=10)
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
        concepts=[
            GraphConcept(
                id=c["key"],
                name=c["name"],
                description=c["description"],
                community=c["community"],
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
        await build(db, gateway, owner_id, kb_id)
    except Exception as e:
        log_event(LogEvent.GRAPH_BUILD_FAILED, exc_info=True, kb=kb_id)
        await repo.set_build(db, kb_id, {"status": "failed", "error": str(e)[:300]})


async def _sections(db: Database, kb_id: str) -> list[dict[str, Any]]:
    """各节原文 (处理完成的文档), 最多 MAX_SECTIONS 节, 每节最多 SECTION_MAX_CHARS 字."""
    ready = {d.id for d in await documents.list_by_kb(db, kb_id) if d.status == "ready"}
    texts: dict[str, str] = {}
    out = []
    for row in await documents.list_sections(db, kb_id):
        doc_id = row["doc_id"]
        if doc_id not in ready:
            continue
        if doc_id not in texts:
            parsed = await documents.get_text(db, doc_id)
            texts[doc_id] = parsed.text if parsed else ""
        start = int(row["char_start"])
        text = texts[doc_id][start : min(int(row["char_end"]), start + SECTION_MAX_CHARS)].strip()
        if len(text) < 40:
            continue
        out.append(
            {
                "doc_id": doc_id,
                "section_id": documents.make_section_id(doc_id, row["seq"]),
                "title": str(row.get("title") or ""),
                "text": text,
            }
        )
        if len(out) >= MAX_SECTIONS:
            break
    return out


@tracing.traced("graph.build")
async def build(db: Database, gateway: LLMGateway, owner_id: str, kb_id: str) -> None:
    sections = await _sections(db, kb_id)
    usage = llm_access.platform_usage(db, owner_id, kb_id)
    batches = merge.batches(sections)
    done = 0
    sem = asyncio.Semaphore(PARALLEL)

    async def one(batch: list[dict[str, Any]]) -> tuple[list[dict[str, Any]], Any]:
        nonlocal done
        async with sem:
            data = await _extract(gateway, usage, batch)
        done += len(batch)
        await repo.set_build(db, kb_id, {"progress": f"{done} / {len(sections)}"})
        return batch, data

    results = await asyncio.gather(*(one(b) for b in batches))
    concepts, relations = merge.merge(results)
    groups = label_propagation(concepts, [(r["source"], r["target"]) for r in relations])
    degree: dict[str, int] = defaultdict(int)
    for r in relations:
        degree[r["source"]] += 1
        degree[r["target"]] += 1
    for key, c in concepts.items():
        c["community"] = groups.get(key, -1)
        c["degree"] = degree[key]
    communities = await _summaries(gateway, usage, concepts, relations)
    await repo.replace_graph(db, kb_id, list(concepts.values()), relations)
    await repo.set_build(
        db,
        kb_id,
        {
            "status": "ready",
            "built_at": datetime.now(UTC),
            "progress": None,
            "communities": communities,
        },
    )


async def _extract(gateway: LLMGateway, usage: UsageHook, batch: list[dict[str, Any]]) -> Any:
    message = "\n\n".join(
        f'<section label="S{i}" title="{s["title"]}">\n{s["text"]}\n</section>'
        for i, s in enumerate(batch, 1)
    )
    try:
        return await ask_json(gateway, usage, prompts.EXTRACT_SYSTEM, message, 3000, step="graph")
    except DomainError as e:  # 一批失败: 这批没有概念, 其他批照常 (图少一块, 比整个失败好)
        log_event(LogEvent.GRAPH_BUILD_FAILED, error=str(e))
        return None


async def _summaries(
    gateway: LLMGateway,
    usage: UsageHook,
    concepts: dict[str, dict[str, Any]],
    relations: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    """最大的几组 (至少 2 个概念) 各写一个标题和摘要. 写不出来的组用最核心的概念名当标题."""
    members: dict[int, list[dict[str, Any]]] = defaultdict(list)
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
