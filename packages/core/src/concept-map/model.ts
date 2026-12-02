/**
 * 知识点图谱 (第二版) 用到的数据规则: 类型、哪些联系要画、知识点有多重要.
 * 设计见 docs/ideas/rag/concept-map-v2.md. 网页和手机共用; 星团的排版在同目录的 stars.ts,
 * 网页其余的排版 (卡片模式、图模式的领域视图、名字、镜头) 在 apps/web/src/features/knowledge-base/utils/concept-map/.
 */

import type { KnowledgeGraph } from "../api";

export type Graph = KnowledgeGraph;
export type Concept = KnowledgeGraph["concepts"][number];
export type Relation = KnowledgeGraph["relations"][number];
export type Size = { w: number; h: number };

/** 视图: 图 (点和线) / 卡片 (领域卡片和知识点标签). 两层 (全图 / 领域视图) 用同一种 */
export type MapMode = "graph" | "cards";
export type MapSelection = { kind: "concept"; id: string } | { kind: "link"; index: number } | null;

/** 知识点 id → 它属于哪个领域 */
export const areaOf = (graph: Graph) => new Map(graph.concepts.map((c) => [c.id, c.community]));

/** 知识点有多重要: 联系越多、出现在越多节越重要 (点的大小、先标谁的名字、标签排在前面) */
export const weight = (c: Concept) => c.degree * 2 + c.mentions.length;

/** 联系是否画线: 跨领域、找到了原文出处的联系.
 * 以前生成的图里还有「流程」(kind = "flow", 没有出处, 画成黑色实线), 不再画: 不一定可靠, 又和联系混在一起不好看 */
export function drawn(r: Relation, area: Map<string, number>) {
  return area.get(r.source) !== area.get(r.target) && r.kind === "link" && r.evidence.length > 0;
}

/** 两个领域之间有几条联系 (a < b) */
export function areaLinks(graph: Graph) {
  const area = areaOf(graph);
  const count = new Map<string, { a: number; b: number; n: number }>();
  for (const r of graph.relations) {
    if (!drawn(r, area)) continue;
    const [a, b] = [area.get(r.source)!, area.get(r.target)!].sort((x, y) => x - y);
    const cur = count.get(`${a}-${b}`) ?? { a, b, n: 0 };
    cur.n += 1;
    count.set(`${a}-${b}`, cur);
  }
  return [...count.values()];
}

/** 一个领域对外的联系 (relations 的下标 + 联系本身), 要画的那些 */
export function linksOfArea(graph: Graph, id: number) {
  const area = areaOf(graph);
  return graph.relations
    .map((r, i) => ({ r, i }))
    .filter(({ r }) => drawn(r, area) && (area.get(r.source) === id || area.get(r.target) === id));
}

/**
 * 图谱页现在显示什么 (网页和手机一样):
 *   none      还没生成过; 或生成失败、一个概念都没留下 (failed = 是失败的那种)
 *   building  正在生成
 *   empty     生成完了但没找到概念 (资料太少)
 *   ready     有概念, 可以画 (手机画星团还要有主题分组, 见 graph/index.tsx)
 */
export type GraphView = { kind: "none"; failed: boolean } | { kind: "building" } | { kind: "empty" } | { kind: "ready" };

export function graphView(graph: Pick<Graph, "status" | "concepts">): GraphView {
  if (graph.status === "none" || (graph.status === "failed" && graph.concepts.length === 0)) return { kind: "none", failed: graph.status === "failed" };
  if (graph.status === "building") return { kind: "building" };
  if (graph.concepts.length === 0) return { kind: "empty" };
  return { kind: "ready" };
}
