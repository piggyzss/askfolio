"""知识点图谱 / GraphRAG (docs/ideas/agent/learner-agent.md 第 4 项): 抽取 → 合并 → 分组 → 摘要, 以及智能体的两个工具.

假模型按系统提示词回固定的 JSON.
"""

import json
import uuid

from app.modules.knowledge_graph import prompts, service
from app.modules.knowledge_graph.communities import key_of, label_propagation
from app.modules.tools import api as tools
from tests.conftest import ALICE, BOB, FakeLLM, as_user, make_kb, run_worker, upload

# 每节要超过 300 字 (短的节会被并进相邻的节), 整篇要超过 1500 字 (短文档整篇算一节)
_MORE = " More detail about this rule follows, so the section is long enough to stay on its own." * 7
DOC = (
    f"# Discounts\n\nA percentage discount is applied to the list price first.{_MORE}\n\n"
    f"# Coupons\n\nA coupon is a fixed amount subtracted after the discount.{_MORE}\n\n"
    f"# Refunds\n\nA partial refund returns money for some items. It is a kind of refund.{_MORE}\n"
).encode()


class GraphLLM(FakeLLM):
    def __init__(self) -> None:
        super().__init__([])

    async def stream(self, *, system, messages, options=None, **kw):
        if system == prompts.EXTRACT_SYSTEM:
            body = {
                "concepts": [
                    {"name": "Discount", "description": "Applied first.", "sections": ["S1"]},
                    {"name": "Coupon", "description": "Fixed amount.", "sections": ["S2", "S2"]},
                    {"name": "coupon ", "description": "dup", "sections": ["S3"]},  # 同名, 合并
                    {"name": "Partial refund", "description": "Some items.", "sections": ["S3"]},
                    {"name": "Refund", "description": "Money back.", "sections": ["S3"]},
                    {"name": "", "description": "no name: dropped"},
                ],
                "relations": [
                    {
                        "source": "Coupon",
                        "target": "Discount",
                        "type": "depends_on",
                        "section": "S2",
                    },
                    {
                        "source": "Discount",
                        "target": "Coupon",
                        "type": "confused_with",
                        "section": "S2",
                    },
                    {
                        "source": "Coupon",
                        "target": "Discount",
                        "type": "confused_with",
                        "section": "S2",
                    },
                    {
                        "source": "Partial refund",
                        "target": "Refund",
                        "type": "is_a",
                        "section": "S3",
                    },
                    {"source": "Refund", "target": "Nowhere", "type": "related_to"},  # 不认识的概念
                    {"source": "Refund", "target": "Coupon", "type": "loves"},  # 不认识的类型
                ],
            }
        else:
            body = {"title": "Pricing rules", "summary": "How discounts and coupons combine."}
        self.chunks = [json.dumps(body)]
        async for e in super().stream(system=system, messages=messages):
            yield e


async def ready_kb(client, db) -> str:
    kb = await make_kb(client, name="Pricing")
    await upload(client, kb, "pricing.md", DOC)
    assert await run_worker(db)
    return kb


# ----------------------------------------------------------------------------- 纯函数


def test_names_are_normalized_for_merging() -> None:
    assert key_of("Partial Refund") == key_of("partial-refund") == key_of(" partial refund ")
    assert key_of("部分退款（Partial）") == key_of("部分退款 partial")


def test_label_propagation_finds_the_groups() -> None:
    groups = label_propagation(
        ["a", "b", "c", "x", "y", "lonely"], [("a", "b"), ("b", "c"), ("a", "c"), ("x", "y")]
    )
    assert groups["a"] == groups["b"] == groups["c"] == 0  # 大的组在前
    assert groups["x"] == groups["y"] == 1
    assert groups["lonely"] == -1
    # 同样的图每次分得一样
    assert groups == label_propagation(
        ["y", "x", "c", "b", "a", "lonely"], [("x", "y"), ("a", "c"), ("b", "c"), ("a", "b")]
    )


# ----------------------------------------------------------------------------- 生成


async def test_build_merges_checks_groups_and_summarizes(client, db, use_llm) -> None:
    use_llm(GraphLLM())
    kb = await ready_kb(client, db)
    r = await client.post(f"/knowledge-bases/{kb}/graph", headers=as_user(ALICE))
    assert r.status_code == 202 and r.json()["data"]["status"] == "building"
    await service.wait_for_builds()

    graph = (await client.get(f"/knowledge-bases/{kb}/graph", headers=as_user(ALICE))).json()[
        "data"
    ]
    assert graph["status"] == "ready"
    names = {c["id"]: c for c in graph["concepts"]}
    assert set(names) == {"discount", "coupon", "partialrefund", "refund"}
    assert [m["title"] for m in names["coupon"]["mentions"]] == ["Coupons", "Refunds"]  # 两批合并
    edges = {(e["source"], e["type"], e["target"]) for e in graph["relations"]}
    assert edges == {
        ("coupon", "depends_on", "discount"),
        ("discount", "confused_with", "coupon"),  # 无方向的只留一条
        ("partialrefund", "is_a", "refund"),
    }
    assert (
        names["coupon"]["community"]
        == names["discount"]["community"]
        != names["refund"]["community"]
    )
    assert graph["communities"][0]["title"] == "Pricing rules"
    # 用量记在后台的「graph」这一步
    assert await db["llm_usage"].count_documents({"step": "graph"}) >= 2


async def test_only_the_owner_builds_and_not_twice_in_a_row(client, db, use_llm) -> None:
    use_llm(GraphLLM())
    kb = await ready_kb(client, db)
    assert (
        await client.post(f"/knowledge-bases/{kb}/graph", headers=as_user(BOB))
    ).status_code == 404
    assert (
        await client.get(f"/knowledge-bases/{kb}/graph", headers=as_user(BOB))
    ).status_code == 404
    assert (
        await client.post(f"/knowledge-bases/{kb}/graph", headers=as_user(ALICE))
    ).status_code == 202
    # 正在生成 / 刚生成过: 409, 不重复花钱
    assert (
        await client.post(f"/knowledge-bases/{kb}/graph", headers=as_user(ALICE))
    ).status_code == 409
    await service.wait_for_builds()
    assert (
        await client.post(f"/knowledge-bases/{kb}/graph", headers=as_user(ALICE))
    ).status_code == 409


async def test_a_failed_build_is_reported(client, db, use_llm, monkeypatch) -> None:
    use_llm(GraphLLM())
    kb = await ready_kb(client, db)

    async def boom(*a, **k):
        raise RuntimeError("database went away")

    monkeypatch.setattr(service.repo, "replace_graph", boom)
    await client.post(f"/knowledge-bases/{kb}/graph", headers=as_user(ALICE))
    await service.wait_for_builds()
    graph = (await client.get(f"/knowledge-bases/{kb}/graph", headers=as_user(ALICE))).json()[
        "data"
    ]
    assert graph["status"] == "failed" and "database went away" in graph["error"]


async def test_no_graph_yet(client, db) -> None:
    kb = await make_kb(client)
    graph = (await client.get(f"/knowledge-bases/{kb}/graph", headers=as_user(ALICE))).json()[
        "data"
    ]
    assert graph == {**graph, "status": "none", "concepts": [], "relations": []}


# ----------------------------------------------------------------------------- 智能体的工具


async def test_the_agent_tools_read_the_graph(client, db, use_llm) -> None:
    kb = await make_kb(client)
    ctx = await tools.open_context(db, ALICE, kb)
    out = await tools.REGISTRY["list_topics"].call(ctx, {})
    assert "No concept map" in out.text  # 还没生成: 告诉模型改用检索

    use_llm(GraphLLM())
    kb = await ready_kb(client, db)
    await client.post(f"/knowledge-bases/{kb}/graph", headers=as_user(ALICE))
    await service.wait_for_builds()
    ctx = await tools.open_context(db, ALICE, kb)
    out = await tools.REGISTRY["list_topics"].call(ctx, {})
    assert "Pricing rules" in out.text and "Coupon" in out.text
    out = await tools.REGISTRY["concept_relations"].call(ctx, {"name": "coupon"})
    assert "Coupon depends on Discount" in out.text and "section_id" in out.text


async def test_deleting_the_kb_deletes_the_graph(client, db, use_llm) -> None:
    use_llm(GraphLLM())
    kb = await ready_kb(client, db)
    await client.post(f"/knowledge-bases/{kb}/graph", headers=as_user(ALICE))
    await service.wait_for_builds()
    await client.delete(f"/knowledge-bases/{kb}", headers=as_user(ALICE))
    for coll in ("graph_concepts", "graph_relations", "graph_builds"):
        assert await db[coll].count_documents({}) == 0


# ----------------------------------------------------------------------------- 抽取的按批缓存


async def test_extraction_is_remembered_per_batch(db, monkeypatch) -> None:
    from app.core.config import get_settings

    monkeypatch.setattr(get_settings(), "graph_extract_cache_seconds", 3600)
    calls: list[str] = []

    async def ask(system: str, message: str, max_tokens: int):
        calls.append(message)
        return None if "broken" in message else {"concepts": [message]}

    remembered = service.remembering(ask)
    batch = f"<section>{uuid.uuid4().hex}</section>"  # 每次跑测试一批新的原文, 不撞上次留下的缓存
    assert await remembered(prompts.EXTRACT_SYSTEM, batch, 3000) == {"concepts": [batch]}
    assert await remembered(prompts.EXTRACT_SYSTEM, batch, 3000) == {"concepts": [batch]}
    assert calls == [batch]  # 同一批原文: 第二次直接用上次的结果
    other = batch + " changed"
    await remembered(prompts.EXTRACT_SYSTEM, other, 3000)
    assert calls == [batch, other]  # 原文变了一个字: 键就变了, 重新抽
    broken = f"broken {uuid.uuid4().hex}"
    await remembered(prompts.EXTRACT_SYSTEM, broken, 3000)
    await remembered(prompts.EXTRACT_SYSTEM, broken, 3000)
    assert calls.count(broken) == 2  # 失败的 (None) 不存, 下次再试


async def test_extraction_cache_can_be_turned_off() -> None:
    async def ask(system: str, message: str, max_tokens: int):
        return {}

    assert service.remembering(ask) is ask  # 测试里默认关 (conftest)
