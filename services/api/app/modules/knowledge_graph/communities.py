"""图的纯函数部分: 概念名规范化、合并抽取结果、社区发现. 不碰数据库、不调模型.

社区发现 (Community Detection): 把联系紧密的概念分成几组. GraphRAG 给每组写一段摘要,
回答「这些资料讲了哪些主题」这类全局问题时, 先看摘要, 不用读全部原文.

这里用**标签传播** (Label Propagation): 每个概念一开始自己一组; 反复让每个概念加入
「邻居里最多的那一组」(按边的权重算), 直到没人再换组. 简单、快, 几百个点一眨眼就完.
微软 GraphRAG 用的是 Leiden 算法 (分得更好, 还能分层), 规模大了再换.
为了结果稳定 (同样的图每次分得一样), 处理顺序和平局时的选择都是确定的.
"""

import re
import unicodedata
from collections import Counter, defaultdict
from collections.abc import Iterable

_PUNCT = re.compile(r"[\s\-_·/,.;:!?()\[\]{}\"'“”‘’「」《》、，。；：！？（）]+")


def key_of(name: str) -> str:
    """概念名 → 合并用的键: 全角转半角、小写、去掉空白和标点. 「Partial Refund」「partial-refund」是同一个."""
    text = unicodedata.normalize("NFKC", name).casefold().strip()
    return _PUNCT.sub("", text)


def label_propagation(
    nodes: Iterable[str], edges: Iterable[tuple[str, str]], rounds: int = 20
) -> dict[str, int]:
    """返回 概念 → 组号 (0, 1, 2…, 大的组在前). 没有任何关系的概念组号为 -1."""
    neighbors: dict[str, Counter[str]] = defaultdict(Counter)
    for a, b in edges:
        if a != b:
            neighbors[a][b] += 1
            neighbors[b][a] += 1
    all_nodes = sorted(set(nodes))
    label = {n: n for n in all_nodes}
    # 关系多的先处理: 让「中心」概念先定下组, 周围的跟着它
    order = sorted(all_nodes, key=lambda n: (-sum(neighbors[n].values()), n))
    for _ in range(rounds):
        changed = False
        for n in order:
            if not neighbors[n]:
                continue
            weight: Counter[str] = Counter()
            for m, w in neighbors[n].items():
                weight[label[m]] += w
            best = max(weight.items(), key=lambda kv: (kv[1], -_rank(kv[0], all_nodes)))[0]
            if best != label[n]:
                label[n], changed = best, True
        if not changed:
            break
    groups: dict[str, list[str]] = defaultdict(list)
    for n in all_nodes:
        if neighbors[n]:
            groups[label[n]].append(n)
    ranked = sorted(groups.values(), key=lambda g: (-len(g), g[0]))
    out = {n: -1 for n in all_nodes}
    for i, members in enumerate(ranked):
        for n in members:
            out[n] = i
    return out


def _rank(node: str, ordered: list[str]) -> int:
    # 平局时选字典序小的标签: 结果和处理顺序无关、每次一样
    return ordered.index(node) if node in ordered else len(ordered)
