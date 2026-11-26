import { describe, expect, it } from "vitest";
import { fitView } from "./camera";
import { cardAreaView, cardLinkRoutes, cardRing, chipIndex, clusterBoxes, ringLink } from "./cards";
import { along, elbow, overlaps, type Rect, wrap, areaOf, drawn, type Graph, type Relation, starLayout } from "@askfolio/core/concept-map";
import { areaViewNames, overviewNames } from "./names";
import { starAreaView } from "./zoom";

// 三个领域 A (6 个知识点) / B (5) / C (4), 三份文档; 领域内有树状的关系, 领域之间有几条带出处的联系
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
const GRAPH: Graph = {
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
const CANVAS = { w: 1100, h: 800 };
const docIndex = new Map(GRAPH.documents.map((d, i) => [d.id, i]));

describe("几何", () => {
  it("折行不把英文单词拆开, 放不下的加省略号", () => {
    expect(wrap("Webpack Loaders 与 Plugins", 160, 14)).toEqual(["Webpack Loaders 与", "Plugins"]);
    expect(wrap("一二三四五六七八九十", 50, 10, 1)).toEqual(["一二三四…"]);
  });
  it("折线只有横竖两段时拐角是圆的, along 按长度取点", () => {
    expect(elbow([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }], 4)).toBe("M0,0 L6,0 Q10,0 10,4 L10,10");
    expect(along([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }], 0.75)).toEqual({ x: 10, y: 5 });
  });
});

describe("要画的联系", () => {
  it("只画跨领域、有出处的联系 (流程和没出处的不画)", () => {
    const area = areaOf(GRAPH);
    const shown = GRAPH.relations.filter((r) => drawn(r, area)).map((r) => `${r.source}-${r.target}`);
    expect(shown).toEqual(["a0-b0", "a1-b2", "a2-c0", "b1-c1"]);
  });
});

describe("星团 (图模式全图)", () => {
  const stars = starLayout(GRAPH, CANVAS);
  it("每个知识点一个点, 每次算的都一样", () => {
    expect(stars.dots.map((d) => d.id).sort()).toEqual(GRAPH.concepts.map((c) => c.id).sort());
    expect(starLayout(GRAPH, CANVAS)).toEqual(stars);
  });
  it("团和团不重叠", () => {
    const rects = [...stars.clusters.values()];
    for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) expect(overlaps(shrink(rects[i]), shrink(rects[j]))).toBe(false);
  });
  it("全图的名字互不重叠", () => {
    const names = overviewNames(GRAPH, stars, null);
    expect(names.length).toBeGreaterThan(0);
    expect(pairsOverlap(names.map((n) => nameBox(n.x, n.y, n.anchor, n.name)))).toBe(false);
  });
});

describe("图模式的领域视图", () => {
  const stars = starLayout(GRAPH, CANVAS);
  const zoom = starAreaView(GRAPH, stars.dots, 0, CANVAS);
  it("这一团的点都在, 有联系的邻居排在右边一列", () => {
    for (let i = 0; i < SIZES[0]; i++) expect(zoom.pos.get(id(0, i))?.side).toBe("focus");
    const neighbors = [...zoom.pos.entries()].filter(([, p]) => p.side === "neighbor");
    expect(neighbors.map(([k]) => k).sort()).toEqual(["b0", "b2", "c0"]);
    expect(new Set(neighbors.map(([, p]) => p.x)).size).toBe(1);
    expect(neighbors.every(([, p]) => p.x > zoom.R)).toBe(true);
  });
  it("每个点都标名字", () => {
    expect(areaViewNames(GRAPH, zoom, stars).map((n) => n.id).sort()).toEqual([...zoom.pos.keys()].sort());
  });
});

describe("卡片模式", () => {
  const stars = starLayout(GRAPH, CANVAS);
  const ring = cardRing(GRAPH, CANVAS, stars.clusters);
  it("全图: 卡片不重叠, 领域之间的线是 L 形 (只有横竖)", () => {
    expect(pairsOverlap([...ring.values()])).toBe(false);
    const { pts } = ringLink(ring.get(0)!, ring.get(1)!);
    expect(pts[1].x === pts[0].x || pts[1].y === pts[0].y).toBe(true);
    expect(pts[2].x === pts[1].x || pts[2].y === pts[1].y).toBe(true);
  });
  it("领域视图: 有联系的知识点单占一行, 贴着朝对方的那条边", () => {
    const boxes = cardAreaView(GRAPH, docIndex, 0, CANVAS, ring);
    const center = boxes.get(0)!;
    expect(center.role).toBe("focus");
    for (const linked of ["a0", "a1", "a2"]) {
      const chip = center.chips.find((c) => c.id === linked)!;
      expect(center.chips.filter((c) => c.y === chip.y)).toHaveLength(1);
    }
    // 邻居只放参与联系的知识点, 其余收成「+N」
    const b = boxes.get(1)!;
    expect(b.role).toBe("neighbor");
    expect(b.chips.map((c) => c.id)).toEqual(expect.arrayContaining(["b0", "b2", "more:1"]));
    expect(b.chips.find((c) => c.id === "more:1")?.more).toBe(3);
  });
  it("领域视图的连线: 只走横竖, 两头落在标签上; 两个邻居之间的联系不画", () => {
    const boxes = cardAreaView(GRAPH, docIndex, 0, CANVAS, ring);
    const routes = cardLinkRoutes(GRAPH, boxes, 0);
    const drawnPairs = [...routes.keys()].map((i) => `${GRAPH.relations[i].source}-${GRAPH.relations[i].target}`);
    expect(drawnPairs.sort()).toEqual(["a0-b0", "a1-b2", "a2-c0"]); // b1-c1 是两个邻居之间的
    const chips = chipIndex(boxes);
    for (const [i, { pts }] of routes) {
      for (let k = 1; k < pts.length; k++) expect(pts[k].x === pts[k - 1].x || pts[k].y === pts[k - 1].y).toBe(true);
      const r = GRAPH.relations[i];
      expect(onChip(pts[0], chips.get(r.source)!)).toBe(true);
      expect(onChip(pts[pts.length - 1], chips.get(r.target)!)).toBe(true);
    }
  });
  it("图模式的全图卡片就是每一团的范围", () => {
    const boxes = clusterBoxes(GRAPH, stars.clusters);
    expect(boxes.get(0)).toMatchObject({ ...stars.clusters.get(0), role: "overview", title: "领域 A" });
  });
});

describe("镜头", () => {
  it("放进说明卡左边剩下的地方, 最多 1 倍", () => {
    const v = fitView([{ x: -100, y: -50, w: 200, h: 100 }], CANVAS, 700, false);
    expect(v.k).toBe(1);
    expect(v.x).toBe(350); // 中心对准可用区域的中间
  });
  it("图模式的领域视图: 说明卡出现时倍数不变, 只往左挪", () => {
    const shown = [{ x: -300, y: -200, w: 800, h: 400 }];
    const full = fitView(shown, CANVAS, CANVAS.w, true);
    const withPanel = fitView(shown, CANVAS, CANVAS.w - 336, true);
    expect(withPanel.k).toBe(full.k);
    expect(withPanel.x).toBeLessThan(full.x);
  });
});

/** 团的范围四周留着边距 (团名、紫线): 去掉边距再比 */
const shrink = (r: Rect): Rect => ({ x: r.x + 14, y: r.y + 40, w: r.w - 28, h: r.h - 54 });

function pairsOverlap(rects: Rect[]) {
  return rects.some((a, i) => rects.some((b, j) => j > i && overlaps(a, b)));
}

function nameBox(x: number, y: number, anchor: "start" | "end" | "middle", name: string): Rect {
  const w = [...name].reduce((s, ch) => s + (ch.charCodeAt(0) > 127 ? 11.5 : 6.7), 0);
  return { x: anchor === "start" ? x : anchor === "end" ? x - w : x - w / 2, y: y - 11, w, h: 13 };
}

function onChip(p: { x: number; y: number }, { box, chip }: { box: Rect; chip: { x: number; y: number; w: number } }) {
  const x = box.x + chip.x,
    y = box.y + chip.y;
  return p.x >= x - 0.01 && p.x <= x + chip.w + 0.01 && p.y >= y - 0.01 && p.y <= y + 28.01;
}
