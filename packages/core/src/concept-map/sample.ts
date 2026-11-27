/**
 * 测试用的小图谱 (网页和共享包的图谱测试共用; 只给测试用, 应用代码不引用):
 * 三个领域 A (6 个知识点) / B (5) / C (4), 三份文档; 领域内有树状的关系, 领域之间有几条带出处的联系.
 */

import type { Graph, Relation } from "./model";

const SIZES = [6, 5, 4];
const id = (a: number, i: number) => `${"abc"[a]}${i}`;
const link = (source: string, target: string, extra: Partial<Relation> = {}): Relation => ({
  source,
  target,
  type: "related_to",
  kind: "link",
  label: "用于",
  why: `${source} 和 ${target} 有关`,
  evidence: [{ doc_id: "d0", section_id: "s0", title: "一节", quote: "原文", char_start: 0, char_end: 2 }],
  ...extra,
});
export const SAMPLE_GRAPH: Graph = {
  status: "ready",
  topic: "测试主题",
  documents: [0, 1, 2].map((i) => ({ id: `d${i}`, name: `文档 ${i}` })),
  communities: SIZES.map((n, a) => ({ id: a, title: `领域 ${"ABC"[a]}`, summary: "", size: n })),
  concepts: SIZES.flatMap((n, a) =>
    Array.from({ length: n }, (_, i) => ({
      id: id(a, i),
      name: `知识点 ${id(a, i)}`,
      description: "",
      community: a,
      hub: false,
      degree: n - i,
      mentions: [{ doc_id: `d${a}`, section_id: `s${a}`, title: "一节" }],
    })),
  ),
  relations: [
    // 领域内: 每个点连向前一个 (一条链)
    ...SIZES.flatMap((n, a) => Array.from({ length: n - 1 }, (_, i): Relation => ({ source: id(a, i), target: id(a, i + 1), type: "part_of", evidence: [] }))),
    link("a0", "b0"),
    link("a1", "b2"),
    link("a2", "c0"),
    link("b1", "c1"),
    link("a3", "b3", { kind: "flow", evidence: [] }), // 流程: 不画
    link("a4", "c2", { evidence: [] }), // 没找到出处: 不画
  ],
};
