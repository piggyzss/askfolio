"""知识点图谱第二版的「整理」: 把抽出来的一堆概念理成一张**连通的关系网** (纯函数, 不碰数据库, 不调模型).
设计见 docs/ideas/rag/concept-map-v2.md; 怎么串起来见 pipeline.py.

模型给的整理方案 (plan) 长这样:

    {"topic": "Webpack 构建",                      中心: 这份资料的主题
     "same": [["MiniCssExtractPlugin", "mini-css-extract-plugin"]],   同一个概念的不同写法, 第一个留下
     "clusters": [{"hub": "Loader", "about": "一句话", "concepts": ["babel-loader", ...]}],
                                                  分几团; 每团一个主干 (可以是已有概念, 也可以是新起的概括名)
     "links": [{"source": "Tree Shaking", "target": "ES6 模块", "type": "depends_on", "label": "依赖"}]}
                                                  团与团之间的关系, 带关系名
    原来还让模型给「流程」(有先后的一串), 不找出处, 画成黑色实线;
    作者觉得不一定可靠、又和联系混在一起不好看, 去掉了.

    check(plan, concepts)   → 问题清单 (空 = 合格). 交回模型修 (pipeline.py 的检查 → 修正循环)
    apply(plan, concepts, relations) → 最终的概念 / 关系 / 各团; 修了几轮还有问题也能用:
                              没归进任何一团的概念, 放进和它关系最多的那一团; 认不出的名字丢掉
    fallback(concepts, relations)  → 整理那一步调用失败时, 退回第一版: 标签传播分组, 没有中心

每个概念最后都属于一团 (community = 团号), 主干 hub = True; 主干连中心、概念连主干的线由前端按团画,
不存成关系. 存的关系: 抽取时的 (五种类型) + 整理给的团间关系 (带 label).
"""

import re
from collections import Counter, defaultdict
from typing import Any

from app.modules.knowledge_graph.communities import key_of, label_propagation
from app.modules.knowledge_graph.merge import RELATION_TYPES
from app.modules.knowledge_graph.shapes import Cluster, Concept, Concepts, Relation

# 模型给的方案里的一团 ({"hub", "about", "concepts"}): 还没校验过, 字段可能缺、类型可能不对, 所以不细标
PlanCluster = dict[str, Any]

MIN_CLUSTERS = 2
MAX_CLUSTERS = 10
# 交给模型整理的概念最多这么多个 (按关系数、出现次数排): 再多提示词太长, 后面的也多半是边角
MAX_CONCEPTS = 150


def ranked(concepts: Concepts, relations: list[Relation]) -> list[Concept]:
    """整理时给模型看的概念: 关系多、出现得多的在前, 最多 MAX_CONCEPTS 个."""
    degree: Counter[str] = Counter()
    for r in relations:
        degree[r["source"]] += 1
        degree[r["target"]] += 1
    order = sorted(
        concepts.values(), key=lambda c: (-degree[c["key"]], -len(c["mentions"]), c["key"])
    )
    return order[:MAX_CONCEPTS]


def language(concepts: list[Concept]) -> str:
    """概念名 (和解释) 主要是哪种语言: 有不少中文字就写中文. 只说「用资料的语言」时, 模型会跟着英文的知识库名
    (比如「Test」) 写成英文, 所以由代码判断后明确告诉它."""
    text = "".join(c["name"] + c.get("description", "") for c in concepts)
    cjk = sum("\u4e00" <= ch <= "\u9fff" for ch in text)
    return "Chinese" if cjk >= max(10, len(text) // 10) else "English"


_ALIAS = re.compile(r"^(.+?)\s*[（(]([^（）()]+)[）)]\s*$")


def look_alike(concepts: list[Concept]) -> list[tuple[str, str]]:
    """可能是同一个概念的两个名字: 一个名字写成「A（B）」, 而 A 或 B 正好是另一个概念的名字
    (比如「懒加载（Code Splitting）」和「Code Splitting」). 分批抽取时各批起名不一样, 整理时模型常常漏看,
    所以由代码先挑出来交给它判断 (不直接合并: 有时括号里只是举例, 两者并不相同)."""
    names = {c["key"]: c["name"] for c in concepts}
    out: list[tuple[str, str]] = []
    for c in concepts:
        m = _ALIAS.match(c["name"])
        if not m:
            continue
        for part in m.groups():
            k = key_of(part)
            if k and k != c["key"] and k in names and (names[k], c["name"]) not in out:
                out.append((c["name"], names[k]))
    return out


def message(
    kb_name: str,
    kb_description: str,
    doc_titles: list[str],
    concepts: list[Concept],
    relations: list[Relation],
) -> str:
    """整理那一步的输入: 知识库是什么 + 全部概念 (名字: 一句解释) + 已经抽到的关系."""
    names = {c["key"]: c["name"] for c in concepts}
    lines = [f"Write the topic, hub names, about and labels in {language(concepts)}."]
    lines.append(f"Library: {kb_name}")
    if kb_description:
        lines.append(f"About: {kb_description}")
    lines.append("Documents: " + "; ".join(doc_titles[:20]))
    lines.append("\nConcepts:")
    lines += [f"- {c['name']}: {c['description'][:120]}" for c in concepts]
    alike = look_alike(concepts)
    if alike:
        lines.append("\nPossibly the same concept (put each real duplicate in \"same\", best name first):")
        lines += [f"- {a} | {b}" for a, b in alike]
    rels = [r for r in relations if r["source"] in names and r["target"] in names][:120]
    if rels:
        lines.append("\nRelations already found:")
        lines += [f"- {names[r['source']]} {r['type']} {names[r['target']]}" for r in rels]
    return "\n".join(lines)


def _names(value: Any) -> list[str]:
    return (
        [str(x).strip() for x in value or [] if str(x).strip()] if isinstance(value, list) else []
    )


def check(plan: Any, concepts: Concepts) -> list[str]:
    """整理方案的问题 (给模型看的英文短句). 空列表 = 合格."""
    if not isinstance(plan, dict):
        return ["Reply with one JSON object in the required shape."]
    issues: list[str] = []
    if not str(plan.get("topic") or "").strip():
        issues.append('"topic" is empty: name the main subject of the whole library.')
    clusters = [
        c
        for c in plan.get("clusters") or []
        if isinstance(c, dict) and str(c.get("hub") or "").strip()
    ]
    if not MIN_CLUSTERS <= len(clusters) <= MAX_CLUSTERS:
        issues.append(
            f"Use between {MIN_CLUSTERS} and {MAX_CLUSTERS} clusters (you gave {len(clusters)})."
        )
    merged = {key_of(n) for group in plan.get("same") or [] for n in _names(group)[1:]}
    hubs = {key_of(str(c["hub"])) for c in clusters}
    known = set(concepts) | hubs
    placed: set[str] = set()
    unknown: list[str] = []
    for c in clusters:
        for name in _names(c.get("concepts")):
            k = key_of(name)
            if k in concepts:
                placed.add(k)
            elif k not in hubs:
                unknown.append(name)
    placed |= hubs & set(concepts)
    missing = [concepts[k]["name"] for k in concepts if k not in placed and k not in merged]
    if missing:
        issues.append(
            "Put every concept into exactly one cluster. Not placed: " + ", ".join(missing[:40])
        )
    for link in plan.get("links") or []:
        if isinstance(link, dict):
            for end in ("source", "target"):
                name = str(link.get(end) or "").strip()
                if name and key_of(name) not in known:
                    unknown.append(name)
    # 联系要连具体的知识点: 两端是新起的主干名 (原文里没有, 找不到出处) 不行
    new_hubs = hubs - set(concepts)
    hub_ends = sorted(
        {
            str(link.get(end) or "").strip()
            for link in plan.get("links") or []
            if isinstance(link, dict)
            for end in ("source", "target")
            if key_of(str(link.get(end) or "")) in new_hubs
        }
    )
    if hub_ends:
        issues.append(
            "Links must connect concepts from the list, not cluster hubs. Replace: "
            + ", ".join(hub_ends[:20])
        )
    if unknown:
        issues.append(
            "Only use the given concept names or your hub names. Unknown: "
            + ", ".join(sorted(set(unknown))[:30])
        )
    # 一团太大 (概念多时超过四分之一): 又成了「一大片混在一起」, 要拆开
    if len(concepts) >= 20:
        limit = max(8, len(concepts) // 4)
        for c in clusters:
            size = len(_names(c.get("concepts")))
            if size > limit:
                issues.append(
                    f'Cluster "{c["hub"]}" has {size} concepts; split it into smaller, '
                    f"more focused clusters (at most {limit} each)."
                )
    if len(clusters) >= 3:
        cluster_of = _cluster_of(clusters, concepts)
        crossing = 0
        for link in plan.get("links") or []:
            if isinstance(link, dict):
                a = cluster_of.get(key_of(str(link.get("source") or "")))
                b = cluster_of.get(key_of(str(link.get("target") or "")))
                crossing += a is not None and b is not None and a != b
        if crossing < len(clusters) - 1:
            issues.append(
                f"Add more links between different clusters (at least {len(clusters) - 1}), "
                "so the clusters are connected to each other, not separate islands."
            )
    return issues


def _cluster_of(clusters: list[PlanCluster], concepts: Concepts) -> dict[str, int]:
    out: dict[str, int] = {}
    for i, c in enumerate(clusters):
        out.setdefault(key_of(str(c["hub"])), i)
        for name in _names(c.get("concepts")):
            out.setdefault(key_of(name), i)
    return out


def apply(
    plan: dict[str, Any],
    concepts: Concepts,
    relations: list[Relation],
) -> tuple[str, Concepts, list[Relation], list[Cluster]]:
    """按整理方案得到 (中心主题, 概念, 关系, 各团). 方案不完美也能用 (见文件开头).

    分四步, 每步一个函数 (顺序不能换: 后一步要用前一步的 alias 和团号):
      ① _merge_same       同一个概念的不同写法合进第一个
      ② _make_clusters    各团: 标出 (或新加) 主干, 给方案里列出的概念标团号
      ③ _with_links       去掉指向不存在概念的关系, 加上整理给的团间联系
      ④ _finish           没归团的兜底归团, 算每个概念连了几条、每团多大
    """
    # 先复制一份: 不改调用方手里的 (流程的状态里还留着原来的, 退回第一版时要用)
    concepts = {k: {**c, "mentions": list(c["mentions"])} for k, c in concepts.items()}
    relations = [{**r} for r in relations]
    alias = _merge_same(plan, concepts, relations)
    clusters = _make_clusters(plan, concepts, alias)
    rels = _with_links(plan, concepts, relations, alias)
    _finish(concepts, rels, clusters)
    topic = str(plan.get("topic") or "").strip()[:80]
    return topic, concepts, rels, clusters


def _merge_same(plan: dict[str, Any], concepts: Concepts, relations: list[Relation]) -> dict[str, str]:
    """① 同一个概念的不同写法: 合进第一个 (出处合并, 关系改指向它). 返回 被合掉的 key → 留下的 key."""
    alias: dict[str, str] = {}
    for group in plan.get("same") or []:
        keys = [key_of(n) for n in _names(group) if key_of(n) in concepts]
        for k in keys[1:]:
            if k == keys[0] or k in alias:
                continue
            alias[k] = keys[0]
            keep = concepts[keys[0]]
            seen = {m["section_id"] for m in keep["mentions"]}
            keep["mentions"] += [
                m for m in concepts.pop(k)["mentions"] if m["section_id"] not in seen
            ]
    for r in relations:
        r["source"] = alias.get(r["source"], r["source"])
        r["target"] = alias.get(r["target"], r["target"])
    return alias


def _make_clusters(plan: dict[str, Any], concepts: Concepts, alias: dict[str, str]) -> list[Cluster]:
    """② 各团: 主干是已有概念就标出来, 不是就新加一个概念 (没有出处). 方案里列出的概念标上团号."""
    clusters = [
        c
        for c in plan.get("clusters") or []
        if isinstance(c, dict) and str(c.get("hub") or "").strip()
    ][:MAX_CLUSTERS]
    out_clusters: list[Cluster] = []
    for c in concepts.values():
        c["community"], c["hub"] = -1, False
    for i, cl in enumerate(clusters):
        hub_name = str(cl["hub"]).strip()[:80]
        hk = alias.get(key_of(hub_name), key_of(hub_name))
        if hk not in concepts:
            concepts[hk] = {
                "key": hk,
                "name": hub_name,
                "description": "",
                "mentions": [],
                "community": -1,
            }
        hub = concepts[hk]
        if hub["community"] != -1 and hub.get("hub"):  # 两团用了同一个主干: 后面那团并进前面
            continue
        hub["community"], hub["hub"] = i, True
        about = str(cl.get("about") or "").strip()[:300]
        if not hub["description"]:
            hub["description"] = about
        out_clusters.append({"id": i, "hub": hk, "title": hub["name"], "summary": about})
        for name in _names(cl.get("concepts")):
            k = alias.get(key_of(name), key_of(name))
            if k in concepts and concepts[k]["community"] == -1:
                concepts[k]["community"] = i
    return out_clusters


def _with_links(
    plan: dict[str, Any], concepts: Concepts, relations: list[Relation], alias: dict[str, str]
) -> list[Relation]:
    """③ 关系: 去掉指向不存在概念的; 加上整理给的团间联系 (带名字)."""
    rels = [
        r
        for r in relations
        if r["source"] in concepts and r["target"] in concepts and r["source"] != r["target"]
    ]
    seen = {(r["source"], r["target"], r["type"]) for r in rels}
    # 联系: 同一对知识点只留一条 (不分方向). 两条说的多半是同一件事, 说明卡里列两遍只会让人糊涂
    linked_pairs: set[frozenset[str]] = set()

    def add(src: str, tgt: str, typ: str, label: str | None, kind: str) -> None:
        s, t = alias.get(key_of(src), key_of(src)), alias.get(key_of(tgt), key_of(tgt))
        pair = frozenset((s, t))
        if kind == "link" and pair in linked_pairs:
            return
        if s in concepts and t in concepts and s != t and (s, t, typ) not in seen:
            seen.add((s, t, typ))
            if kind == "link":
                linked_pairs.add(pair)
            # kind: "link" = 整理给的联系 (下一步 evidence 找出处, 找不到就丢掉)
            rels.append(
                {
                    "source": s,
                    "target": t,
                    "type": typ,
                    "section_id": None,
                    "label": label,
                    "kind": kind,
                }
            )

    for link in plan.get("links") or []:
        if isinstance(link, dict):
            typ = str(link.get("type") or "related_to")
            label = str(link.get("label") or "").strip()[:20] or None
            add(
                str(link.get("source") or ""),
                str(link.get("target") or ""),
                typ if typ in RELATION_TYPES else "related_to",
                label,
                "link",
            )
    return rels


def _finish(concepts: Concepts, rels: list[Relation], clusters: list[Cluster]) -> None:
    """④ 还没归团的: 放进和它关系最多的那一团 (一条关系都没有 → 最大的那一团); 再算连了几条、每团多大."""
    if clusters:
        _place_leftovers(concepts, rels, clusters)
    degree: Counter[str] = Counter()
    for r in rels:
        degree[r["source"]] += 1
        degree[r["target"]] += 1
    for k, c in concepts.items():
        c["degree"] = degree[k]
    size = Counter(c["community"] for c in concepts.values())
    for cl in clusters:
        cl["size"] = size[cl["id"]]


def _place_leftovers(concepts: Concepts, rels: list[Relation], clusters: list[Cluster]) -> None:
    neighbors: dict[str, list[str]] = defaultdict(list)
    for r in rels:
        neighbors[r["source"]].append(r["target"])
        neighbors[r["target"]].append(r["source"])
    biggest = Counter(c["community"] for c in concepts.values() if c["community"] >= 0)
    default = biggest.most_common(1)[0][0] if biggest else clusters[0]["id"]
    for _ in range(3):  # 邻居刚被放进去, 下一轮自己也能跟着放
        for c in concepts.values():
            if c["community"] != -1:
                continue
            votes = Counter(
                concepts[n]["community"]
                for n in neighbors[c["key"]]
                if concepts[n]["community"] >= 0
            )
            if votes:
                c["community"] = votes.most_common(1)[0][0]
    for c in concepts.values():
        if c["community"] == -1:
            c["community"] = default


def fallback(concepts: Concepts, relations: list[Relation]) -> Concepts:
    """整理失败时: 第一版的做法 (标签传播分组, 组号 -1 = 孤立), 没有中心和主干."""
    groups = label_propagation(concepts, [(r["source"], r["target"]) for r in relations])
    degree: Counter[str] = Counter()
    for r in relations:
        degree[r["source"]] += 1
        degree[r["target"]] += 1
    for k, c in concepts.items():
        c["community"], c["degree"], c["hub"] = groups.get(k, -1), degree[k], False
    return concepts
