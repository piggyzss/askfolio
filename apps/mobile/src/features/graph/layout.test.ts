import { labelBox, overlaps, type Rect, starLayout, textWidth } from "@askfolio/core/concept-map";
import { SAMPLE_GRAPH as GRAPH } from "@askfolio/core/concept-map/sample";
import { describe, expect, it } from "vitest";
import { clusterLayout } from "./cluster-layout";
import { fitMap, mapNames, mapPills, NAMES_AT } from "./map-layout";

const CANVAS = { w: 700, h: 1150 };
const stars = starLayout(GRAPH, CANVAS);
const SCREEN = { w: 390, h: 844 };
const noOverlap = (rects: Rect[]) => rects.every((a, i) => rects.every((b, j) => j <= i || !overlaps(a, b)));
// 名字占的框: 和排版时用的同一个算法 (宽度按字数估, 见 core 的 textWidth)
const nameBox = (n: { x: number; y: number; anchor: "start" | "end" | "middle"; label: string }, f: number): Rect => labelBox([n.x, n.y, n.anchor], textWidth(n.label, f), f, 0);

describe("全屏地图", () => {
  const box = { x: 12, y: 100, w: SCREEN.w - 24, h: SCREEN.h - 140 };
  const fit = fitMap(stars, box);

  it("整张图放得进屏幕 (标题栏和按钮让出来)", () => {
    for (const c of stars.clusters.values()) {
      expect(c.x * fit.k + fit.x).toBeGreaterThanOrEqual(box.x - 0.01);
      expect((c.x + c.w) * fit.k + fit.x).toBeLessThanOrEqual(box.x + box.w + 0.01);
      expect(c.y * fit.k + fit.y).toBeGreaterThanOrEqual(box.y - 0.01);
      expect((c.y + c.h) * fit.k + fit.y).toBeLessThanOrEqual(box.y + box.h + 0.01);
    }
  });

  it("缩小时只标团名, 放大后才标知识点的名字", () => {
    const small = { ...fit, k: NAMES_AT - 0.1 };
    expect(mapNames(GRAPH, stars, small, SCREEN, mapPills(GRAPH, stars, small))).toEqual([]);
    const big = { k: 1.5, x: 0, y: 0 };
    expect(mapNames(GRAPH, stars, big, SCREEN, mapPills(GRAPH, stars, big)).length).toBeGreaterThan(0);
  });

  it("名字和团名、名字和名字互不重叠", () => {
    const v = { k: 1.2, x: -20, y: 0 };
    const pills = mapPills(GRAPH, stars, v);
    const names = mapNames(GRAPH, stars, v, SCREEN, pills);
    expect(names.length).toBeGreaterThan(0);
    expect(noOverlap([...pills.map((p) => ({ x: p.x, y: p.y, w: p.w, h: 26 })), ...names.map((n) => nameBox(n, 11))])).toBe(true);
  });
});

describe("一团的联系图", () => {
  const W = 350;
  const layout = clusterLayout(GRAPH, stars, 0, W);

  it("这一团的每个点都在, 都在页面宽度里", () => {
    const ids = GRAPH.concepts.filter((c) => c.community === 0).map((c) => c.id).sort();
    expect([...layout.pos.keys()].sort()).toEqual(ids);
    for (const p of layout.pos.values()) expect(p.x - p.r >= 0 && p.x + p.r <= W).toBe(true);
  });

  it("每条跨团联系一行: 关系名一行一个, 下面的知识点在关系名下面", () => {
    expect(layout.links.map((l) => `${l.me}-${l.other}`).sort()).toEqual(["a0-b0", "a1-b2", "a2-c0"]);
    const rows = layout.links.map((l) => l.ly);
    expect(new Set(rows).size).toBe(rows.length);
    const treeBottom = Math.max(...[...layout.pos.values()].map((p) => p.y + p.r));
    for (const l of layout.links) {
      expect(l.ly).toBeGreaterThan(treeBottom);
      expect(l.y).toBeGreaterThan(Math.max(...rows));
    }
  });

  it("树上的名字不出页面、互不重叠, 也不压在点上", () => {
    const boxes = layout.names.map((n) => nameBox(n, 10.5));
    expect(boxes.length).toBeGreaterThan(0);
    for (const b of boxes) expect(b.x >= 0 && b.x + b.w <= W).toBe(true);
    const dots = [...layout.pos.values()].map((p) => ({ x: p.x - p.r, y: p.y - p.r, w: 2 * p.r, h: 2 * p.r }));
    expect(noOverlap(boxes)).toBe(true);
    expect(boxes.some((b) => dots.some((d) => overlaps(b, d)))).toBe(false);
  });
});
