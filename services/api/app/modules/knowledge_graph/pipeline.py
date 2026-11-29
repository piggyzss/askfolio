"""生成知识点图谱的流程 (LangGraph): 把抽出来的散点整理成一张以主题为中心、连通的关系网.
设计见 docs/ideas/rag/concept-map-v2.md; 每一步的纯计算在 merge.py / organize.py.

    START → extract → merge → organize ─┬─ 整理失败 (模型没给出能用的方案) ───────────────┐
                                        └─▶ check ─┬─ 有问题、还能再修 → fix ─┐            │
                                              ▲    │                          │            │
                                              └────┼──────────────────────────┘            │
                                                   └─ 合格, 或修够了 → finalize ◀───────────┘ → evidence → END

    extract   各批原文各调一次模型, 抽概念和关系 (并发, 每批做完报一次进度)
    merge     同名概念合并、关系去重 (merge.py)
    organize  一次模型调用: 中心主题、同义合并、分团 + 主干、团间关系 (organize.py 的方案格式)
    check     纯代码检查方案: 漏了概念、名字对不上、团太多太少、团之间没连起来 → 问题清单
    fix       把问题清单交回模型, 要一版改好的 (最多 MAX_FIX_ROUNDS 轮)
    finalize  按方案落成最终的图; 修够了还有小问题也能用 (organize.apply 会兜底);
              整理失败 → 退回第一版 (标签传播分组, 没有中心)
    evidence  给整理出的每条联系找出处 (evidence.py): 把两端概念出现过的章节原文交给模型, 各摘一句原文作证据、
              写一句为什么相连; 代码逐字核对引用, 对不上的丢掉, 一句证据都没有的联系整条不画

和学习链路那张图 (app/modules/learn/graph/graph.py) 的区别: 那张跨很多次请求, 要存档器和 interrupt;
这张一次跑完 (在后台任务里), 不需要存档. 循环一样是代码驱动的条件边 (after_check 看问题清单和轮数).
依赖 (调模型、报进度) 用 partial 装进节点, 测试时换成假的.
"""

import asyncio
import json
from collections.abc import Awaitable, Callable
from functools import partial
from typing import Any, TypedDict

from langgraph.graph import END, START, StateGraph

from app.modules.knowledge_graph import evidence, merge, organize, prompts
from app.modules.knowledge_graph.shapes import (
    Cluster,
    Concepts,
    EvidenceBatch,
    Proof,
    Relation,
    SectionInput,
)

MAX_FIX_ROUNDS = 2
PARALLEL = 3

# 调一次模型要一个 JSON: (系统提示词, 消息, 最多几个 token) → 解析好的 JSON; 失败返回 None
AskJson = Callable[[str, str, int], Awaitable[Any]]
Progress = Callable[[int, int], Awaitable[None]]


class GraphState(TypedDict, total=False):
    # 输入
    kb_name: str
    kb_description: str
    doc_titles: list[str]
    sections: list[SectionInput]
    # 中间
    results: list[tuple[merge.Batch, Any]]  # 每批: (这一批的原文, 模型回的 JSON; 失败是 None)
    concepts: Concepts
    relations: list[Relation]
    message: str  # 整理那一步的输入 (修的时候还要用)
    plan: Any  # 模型给的整理方案; None = 整理失败
    issues: list[str]
    rounds: int
    # 输出
    topic: str
    clusters: list[Cluster]
    organized: bool  # False = 退回了第一版


async def extract(state: GraphState, *, ask: AskJson, progress: Progress) -> GraphState:
    sections = state["sections"]
    batches = merge.batches(sections)
    done = 0
    sem = asyncio.Semaphore(PARALLEL)

    async def one(batch: merge.Batch) -> tuple[merge.Batch, Any]:
        nonlocal done
        message = "\n\n".join(
            f'<section label="S{i}" title="{s["title"]}">\n{s["text"]}\n</section>'
            for i, s in enumerate(batch, 1)
        )
        async with sem:
            data = await ask(
                prompts.EXTRACT_SYSTEM, message, 3000
            )  # 一批失败: 这批没有概念, 其他批照常
        done += len(batch)
        await progress(done, len(sections))
        return batch, data

    return {"results": list(await asyncio.gather(*(one(b) for b in batches)))}


def merge_step(state: GraphState) -> GraphState:
    concepts, relations = merge.merge(state["results"])
    return {"concepts": concepts, "relations": relations}


async def organize_step(state: GraphState, *, ask: AskJson) -> GraphState:
    concepts, relations = state["concepts"], state["relations"]
    if len(concepts) < 3:  # 概念太少, 不用整理
        return {"plan": None, "rounds": 0}
    msg = organize.message(
        state.get("kb_name", ""),
        state.get("kb_description", ""),
        state.get("doc_titles", []),
        organize.ranked(concepts, relations),
        relations,
    )
    return {"message": msg, "plan": await ask(prompts.ORGANIZE_SYSTEM, msg, 6000), "rounds": 0}


def after_organize(state: GraphState) -> str:
    return "check" if isinstance(state.get("plan"), dict) else "finalize"


def check(state: GraphState) -> GraphState:
    return {"issues": organize.check(state["plan"], state["concepts"])}


def after_check(state: GraphState) -> str:
    return "fix" if state["issues"] and state["rounds"] < MAX_FIX_ROUNDS else "finalize"


async def fix(state: GraphState, *, ask: AskJson) -> GraphState:
    msg = prompts.fix_message(
        state["message"], json.dumps(state["plan"], ensure_ascii=False), state["issues"]
    )
    plan = await ask(prompts.ORGANIZE_SYSTEM, msg, 6000)
    # 修的那次调用失败了: 留着上一版 (finalize 会兜底), 不再修
    if not isinstance(plan, dict):
        return {"rounds": MAX_FIX_ROUNDS}
    return {"plan": plan, "rounds": state["rounds"] + 1}


def finalize(state: GraphState) -> GraphState:
    plan = state.get("plan")
    if isinstance(plan, dict):
        topic, concepts, relations, clusters = organize.apply(
            plan, state["concepts"], state["relations"]
        )
        if clusters:
            return {
                "topic": topic,
                "concepts": concepts,
                "relations": relations,
                "clusters": clusters,
                "organized": True,
            }
    concepts = organize.fallback(state["concepts"], state["relations"])
    return {"topic": "", "concepts": concepts, "clusters": [], "organized": False}


async def evidence_step(state: GraphState, *, ask: AskJson) -> GraphState:
    relations = state["relations"]
    if not state.get("organized"):
        return {}
    links = [r for r in relations if r.get("kind") == "link"]
    sem = asyncio.Semaphore(PARALLEL)

    async def one(batch: EvidenceBatch) -> dict[int, Proof]:
        async with sem:
            reply = await ask(prompts.EVIDENCE_SYSTEM, evidence.message(batch), 3000)
        return evidence.verify(reply, batch)

    found: dict[int, Proof] = {}
    for part in await asyncio.gather(
        *(one(b) for b in evidence.batches(links, state["concepts"], state["sections"]))
    ):
        found.update(part)
    kept = []
    for r in relations:
        if r.get("kind") != "link":
            kept.append(r)
            continue
        proof = found.get(links.index(r))
        if proof:
            kept.append({**r, **proof})
    return {"relations": kept}


def build_graph(*, ask: AskJson, progress: Progress, extract_ask: AskJson | None = None):  # type: ignore[no-untyped-def]
    """extract_ask: 抽取那一步专用的调用 (服务层传带缓存的, 见 service.remembering); 不给就和其他步一样用 ask.

    为什么不用 LangGraph 自带的节点缓存 (add_node(..., cache_policy=CachePolicy(...))):
    它按整个节点的输入算一个键, 这里的输入是全部章节, 加一份文档整个键就变了, 一批也用不上.
    要的是 "每批一个键", 所以缓存放在节点里面那次模型调用上.
    """
    graph = StateGraph(GraphState)
    graph.add_node("extract", partial(extract, ask=extract_ask or ask, progress=progress))
    graph.add_node("merge", merge_step)
    graph.add_node("organize", partial(organize_step, ask=ask))
    graph.add_node("check", check)
    graph.add_node("fix", partial(fix, ask=ask))
    graph.add_node("finalize", finalize)
    graph.add_node("evidence", partial(evidence_step, ask=ask))
    graph.add_edge(START, "extract")
    graph.add_edge("extract", "merge")
    graph.add_edge("merge", "organize")
    graph.add_conditional_edges("organize", after_organize, ["check", "finalize"])
    graph.add_conditional_edges("check", after_check, ["fix", "finalize"])
    graph.add_edge("fix", "check")
    graph.add_edge("finalize", "evidence")
    graph.add_edge("evidence", END)
    return graph.compile()
