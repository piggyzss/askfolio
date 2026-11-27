"""知识点图谱第二版 (docs/ideas/rag/concept-map-v2.md): 整理成连通的关系网.

纯函数   organize.check 找出方案的问题; organize.apply 按方案落地 (同义合并、新主干、团间关系、兜底归团)
流程     pipeline.py 的「检查 → 修正」循环: 第一版方案漏了概念 → 交回去修 → 第二版合格 → 写库
"""

import json
from typing import Any

from app.modules.knowledge_graph import evidence, organize, prompts, service
from tests.conftest import ALICE, FakeLLM, as_user
from tests.test_knowledge_graph import GraphLLM, ready_kb


def concepts(*names: str) -> dict:
    from app.modules.knowledge_graph.communities import key_of

    return {
        key_of(n): {"key": key_of(n), "name": n, "description": "", "mentions": []} for n in names
    }


GOOD = {
    "topic": "Webpack build",
    "same": [["MiniCssExtractPlugin", "mini-css-extract"]],
    "clusters": [
        {
            "hub": "Loader",
            "about": "Turns files into modules.",
            "concepts": ["css-loader", "babel-loader"],
        },
        {"hub": "Plugin", "about": "Hooks into the build.", "concepts": ["MiniCssExtractPlugin"]},
        {"hub": "Performance", "about": "Smaller, faster bundles.", "concepts": ["Tree Shaking"]},
    ],
    "links": [
        {
            "source": "MiniCssExtractPlugin",
            "target": "css-loader",
            "type": "related_to",
            "label": "works with",
        },
        {
            "source": "Tree Shaking",
            "target": "babel-loader",
            "type": "depends_on",
            "label": "depends on",
        },
    ],
}
ALL = concepts(
    "Loader",
    "Plugin",
    "css-loader",
    "babel-loader",
    "MiniCssExtractPlugin",
    "mini-css-extract",
    "Tree Shaking",
)


def test_check_passes_a_complete_plan() -> None:
    assert organize.check(GOOD, ALL) == []


def test_check_finds_missing_unknown_and_islands() -> None:
    plan = {
        **GOOD,
        "topic": "",
        "clusters": GOOD["clusters"][:2] + [{"hub": "Performance", "concepts": ["Magic"]}],
        "links": [],
    }
    issues = " ".join(organize.check(plan, ALL))
    assert "topic" in issues
    assert "Not placed: Tree Shaking" in issues  # 漏了
    assert "Unknown: Magic" in issues  # 名字对不上
    assert "links between different clusters" in issues  # 团之间没连起来
    assert organize.check("not json", ALL)  # 根本不是方案


def test_apply_builds_one_connected_map() -> None:
    topic, out, rels, clusters = organize.apply(GOOD, ALL, [])
    assert topic == "Webpack build"
    assert "minicssextract" not in out  # 同义合并进 MiniCssExtractPlugin
    assert [c["title"] for c in clusters] == ["Loader", "Plugin", "Performance"]
    assert (
        out["performance"]["hub"]
        and out["performance"]["description"] == "Smaller, faster bundles."
    )  # 新起的主干
    assert out["loader"]["hub"] and out["cssloader"]["community"] == 0
    labels = {(r["source"], r["target"]): (r["type"], r.get("label")) for r in rels}
    assert labels[("minicssextractplugin", "cssloader")] == ("related_to", "works with")
    assert all(r.get("kind") != "flow" for r in rels)  # 不再画流程
    assert all(c["community"] >= 0 for c in out.values())  # 没有孤点


def test_apply_places_leftovers_next_to_their_neighbors() -> None:
    plan = {**GOOD, "clusters": GOOD["clusters"][:2]}  # Tree Shaking 没归团
    rels = [
        {"source": "treeshaking", "target": "cssloader", "type": "related_to", "section_id": None}
    ]
    _, out, _, _ = organize.apply(plan, ALL, rels)
    assert out["treeshaking"]["community"] == out["cssloader"]["community"]


# ----------------------------------------------------------------------------- 整条流程: 检查 → 修正


class OrganizingLLM(GraphLLM):
    """抽取用 GraphLLM 的固定结果; 整理第一次漏掉 Refund (检查不通过), 修正后合格."""

    def __init__(self) -> None:
        super().__init__()
        self.organize_calls = 0

    async def stream(self, *, system, messages, options=None, **kw):
        if system == prompts.EVIDENCE_SYSTEM:
            # 每个章节都试两句: 只有真在那一节原文里的会被留下; 最后一句是编的, 要被丢掉
            quotes = [
                {"section": f"S{i}", "quote": q}
                for i in range(1, 4)
                for q in (
                    "A partial refund returns money for some items.",
                    "A coupon is a fixed amount",
                )
            ] + [{"section": "S1", "quote": "Coupons are never refunded."}]
            self.chunks = [
                json.dumps(
                    {
                        "links": [
                            {
                                "id": 0,
                                "supported": True,
                                "why": "Refunds give coupon money back.",
                                "quotes": quotes,
                            }
                        ]
                    }
                )
            ]
            async for e in FakeLLM.stream(self, system=system, messages=messages):
                yield e
            return
        if system != prompts.ORGANIZE_SYSTEM:
            async for e in super().stream(system=system, messages=messages):
                yield e
            return
        self.organize_calls += 1
        clusters = [
            {
                "hub": "Pricing",
                "about": "How prices are computed.",
                "concepts": ["Discount", "Coupon"],
            },
            {
                "hub": "Refunds",
                "about": "Money back.",
                "concepts": ["Partial refund"] + (["Refund"] if self.organize_calls > 1 else []),
            },
        ]
        body = {
            "topic": "Checkout rules",
            "clusters": clusters,
            "links": [
                {"source": "Refund", "target": "Coupon", "type": "related_to", "label": "returns"}
            ],
        }
        self.chunks = [json.dumps(body)]
        async for e in FakeLLM.stream(self, system=system, messages=messages):
            yield e


async def test_build_organizes_with_a_fix_round(client, db, use_llm) -> None:
    llm = OrganizingLLM()
    use_llm(llm)
    kb = await ready_kb(client, db)
    await client.post(f"/knowledge-bases/{kb}/graph", headers=as_user(ALICE))
    await service.wait_for_builds()

    graph = (await client.get(f"/knowledge-bases/{kb}/graph", headers=as_user(ALICE))).json()[
        "data"
    ]
    assert graph["status"] == "ready" and graph["topic"] == "Checkout rules"
    assert llm.organize_calls == 2  # 第一次漏了 Refund → 修了一次
    by_id = {c["id"]: c for c in graph["concepts"]}
    assert by_id["pricing"]["hub"] and by_id["refunds"]["hub"]
    assert by_id["refund"]["community"] == by_id["partialrefund"]["community"] == 1
    assert [c["title"] for c in graph["communities"]] == ["Pricing", "Refunds"]
    link = next(r for r in graph["relations"] if r["label"] == "returns")
    assert link["kind"] == "link" and link["why"] == "Refunds give coupon money back."
    quotes = [e["quote"] for e in link["evidence"]]
    assert "Coupons are never refunded." not in quotes  # 编的引用被丢掉
    assert {"A partial refund returns money for some items.", "A coupon is a fixed amount"} <= set(
        quotes
    )


def test_language_follows_the_concepts_not_the_library_name() -> None:
    zh = [
        {"name": "热更新", "description": "改了代码不刷新页面就生效"},
        {"name": "Tree Shaking", "description": "删掉没用到的导出"},
    ]
    assert organize.language(zh) == "Chinese"
    assert (
        organize.language([{"name": "Coupon", "description": "A fixed amount off."}]) == "English"
    )


def test_check_asks_to_split_a_cluster_that_swallows_everything() -> None:
    many = concepts(*[f"Concept {i}" for i in range(20)])
    plan = {
        "topic": "T",
        "clusters": [
            {"hub": "Big", "concepts": [f"Concept {i}" for i in range(18)]},
            {"hub": "Small", "concepts": ["Concept 18", "Concept 19"]},
        ],
    }
    assert any('Cluster "Big" has 18 concepts' in i for i in organize.check(plan, many))


# ----------------------------------------------------------------------------- 出处: 逐字核对


SECTION = {
    "doc_id": "d1",
    "section_id": "d1:3",
    "title": "Tree Shaking",
    "char_start": 100,
    "text": "Tree shaking removes unused exports.\nIt   works because ES module\nimports are static.",
}


def test_verify_keeps_real_quotes_and_finds_their_position() -> None:
    batch = {"links": [{"id": 0}], "sections": {"S1": SECTION}}
    reply = {
        "links": [
            {
                "id": 0,
                "why": "ESM makes it possible.",
                "quotes": [
                    {
                        "section": "S1",
                        "quote": "It works because ES module imports are static.",
                    },  # 空白和原文不一样, 也算
                    {"section": "S1", "quote": "Tree shaking deletes everything."},  # 编的
                ],
            }
        ]
    }
    found = evidence.verify(reply, batch)[0]
    assert found["why"] == "ESM makes it possible." and len(found["evidence"]) == 1
    e = found["evidence"][0]
    assert (
        SECTION["text"][e["char_start"] - 100 : e["char_end"] - 100]
        == "It   works because ES module\nimports are static."
    )


def test_verify_drops_links_without_any_real_quote() -> None:
    batch = {"links": [{"id": 0}, {"id": 1}], "sections": {"S1": SECTION}}
    reply = {
        "links": [
            {"id": 0, "quotes": [{"section": "S1", "quote": "Made up sentence here."}]},
            {"id": 1, "supported": False},
        ]
    }
    assert evidence.verify(reply, batch) == {}


def test_check_rejects_links_between_new_hub_names() -> None:
    plan = {
        **GOOD,
        "links": [
            *GOOD["links"],
            {"source": "Performance", "target": "Loader", "type": "related_to"},
        ],
    }
    assert any("not cluster hubs. Replace: Performance" in i for i in organize.check(plan, ALL))


def test_verify_tolerates_changed_punctuation_and_markdown() -> None:
    section = {
        **SECTION,
        "text": "React 在内存中对比虚拟 DOM → 找出所有差异 → **一次性**更新真实 DOM。",
    }
    batch = {"links": [{"id": 0}], "sections": {"S1": section}}
    reply = {
        "links": [
            {
                "id": 0,
                "quotes": [
                    {
                        "section": "S1",
                        "quote": "React 在内存中对比虚拟 DOM - 找出所有差异 - 一次性更新真实 DOM",
                    }
                ],
            }
        ]
    }
    e = evidence.verify(reply, batch)[0]["evidence"][0]
    assert e["quote"] == "React 在内存中对比虚拟 DOM → 找出所有差异 → **一次性**更新真实 DOM"


def test_look_alike_finds_bracketed_aliases() -> None:
    concepts = [
        {"key": "懒加载codesplitting", "name": "懒加载（Code Splitting）", "description": ""},
        {"key": "codesplitting", "name": "Code Splitting", "description": ""},
        {"key": "entry入口", "name": "Entry (入口)", "description": ""},
        {"key": "入口", "name": "入口", "description": ""},
        {"key": "babelloader", "name": "babel-loader", "description": ""},
        {"key": "loader", "name": "Loader", "description": ""},
    ]
    alike = organize.look_alike(concepts)
    assert ("懒加载（Code Splitting）", "Code Splitting") in alike
    assert ("Entry (入口)", "入口") in alike
    # 名字里包含另一个名字不算 (babel-loader 不是 Loader)
    assert all("babel-loader" not in pair for pair in alike)
    assert "Possibly the same concept" in organize.message("kb", "", [], concepts, [])


def test_apply_keeps_one_link_per_pair() -> None:
    concepts = {
        k: {"key": k, "name": n, "description": "", "mentions": []}
        for k, n in [("a", "A"), ("b", "B"), ("c", "C"), ("d", "D")]
    }
    plan = {
        "topic": "t",
        "clusters": [{"hub": "A", "concepts": ["A", "B"]}, {"hub": "C", "concepts": ["C", "D"]}],
        "links": [
            {"source": "B", "target": "D", "type": "related_to", "label": "x"},
            {"source": "D", "target": "B", "type": "depends_on", "label": "y"},
        ],
    }
    _, _, rels, _ = organize.apply(plan, concepts, [])
    links = [r for r in rels if r.get("kind") == "link"]
    assert len(links) == 1 and links[0]["label"] == "x"


async def test_busy_platform_is_retried(monkeypatch: Any) -> None:
    """平台忙 (429) 时等一会儿再试, 不是直接丢掉这一批."""
    from app.core.errors import LLMUnavailableError

    monkeypatch.setattr(service, "BUSY_WAITS", (0, 0))
    calls = {"n": 0}

    async def flaky(*args: Any, **kwargs: Any) -> Any:
        calls["n"] += 1
        if calls["n"] < 3:
            raise LLMUnavailableError("LLM is busy (HTTP 429)")
        return {"ok": True}

    monkeypatch.setattr(service, "ask_json", flaky)
    ask = service.asker(None, None)  # type: ignore[arg-type]
    assert await ask("s", "m", 10) == {"ok": True}
    assert calls["n"] == 3


# ----------------------------------------------------------------------------- 分批与合并 (merge.py)


def _section(i: int, size: int) -> dict:
    return {"doc_id": "d", "section_id": f"d:{i}", "title": f"T{i}", "text": "x" * size, "char_start": 0}


def test_batches_keep_order_and_start_a_new_batch_before_overflowing() -> None:
    from app.modules.knowledge_graph import merge

    sections = [_section(0, 4000), _section(1, 2000), _section(2, 2000), _section(3, 9000)]
    out = merge.batches(sections)  # type: ignore[arg-type]
    assert [[s["section_id"] for s in b] for b in out] == [["d:0", "d:1"], ["d:2"], ["d:3"]]
    assert merge.batches([]) == []


def test_merge_joins_names_validates_and_dedupes_relations() -> None:
    from app.modules.knowledge_graph import merge

    a, b = _section(0, 10), _section(1, 10)
    results = [
        (
            [a, b],
            {
                "concepts": [
                    {"name": "Partial Refund", "description": "Give some money back.", "sections": ["S1"]},
                    {"name": "Coupon", "sections": ["S2", "S9"]},  # S9 不是这一批的节: 不算出处
                    {"name": "  "},  # 空名字: 丢掉
                ],
                "relations": [
                    {"source": "Coupon", "target": "partial-refund", "type": "confused_with", "section": "S1"},
                    {"source": "Coupon", "target": "Coupon", "type": "is_a"},  # 自己指向自己
                    {"source": "Coupon", "target": "Ghost", "type": "is_a"},  # 另一头不是抽出来的概念
                    {"source": "Coupon", "target": "Partial Refund", "type": "likes"},  # 类型不认识
                ],
            },
        ),
        (
            [b],
            {
                "concepts": [{"name": "partial refund", "description": "later", "sections": ["S1"]}],
                # 「容易混淆」没有方向: 反过来再说一遍算同一条
                "relations": [{"source": "Partial Refund", "target": "Coupon", "type": "confused_with"}],
            },
        ),
        ([a], None),  # 这一批调用失败: 跳过
    ]
    concepts, relations = merge.merge(results)  # type: ignore[arg-type]
    assert sorted(concepts) == ["coupon", "partialrefund"]
    refund = concepts["partialrefund"]
    assert refund["name"] == "Partial Refund"  # 第一次出现的写法
    assert refund["description"] == "Give some money back."  # 先到的解释不被覆盖
    assert [m["section_id"] for m in refund["mentions"]] == ["d:0", "d:1"]  # 两批的出处合在一起
    assert [m["section_id"] for m in concepts["coupon"]["mentions"]] == ["d:1"]
    assert relations == [
        {"source": "coupon", "target": "partialrefund", "type": "confused_with", "section_id": "d:0"}
    ]
