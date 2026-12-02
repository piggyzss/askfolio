import { describe, expect, it } from "vitest";
import { boundsOf, fitInto, zoomAround } from "./camera";
import { along, elbow, overlaps, type Rect, textWidth, wrap } from "./geometry";
import { firstFree, labelBox, sideSpots, truncate } from "./labels";
import { areaOf, drawn, graphView } from "./model";
import { SAMPLE_GRAPH as GRAPH } from "./sample";
import { starLayout } from "./stars";

const CANVAS = { w: 1100, h: 800 };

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
  // 团的框四周留了名字的空白, 去掉空白后不能重叠
  const shrink = (r: Rect): Rect => ({ x: r.x + 14, y: r.y + 40, w: r.w - 28, h: r.h - 54 });
  it("每个知识点一个点, 每次算的都一样", () => {
    expect(stars.dots.map((d) => d.id).sort()).toEqual(GRAPH.concepts.map((c) => c.id).sort());
    expect(starLayout(GRAPH, CANVAS)).toEqual(stars);
  });
  it("团和团不重叠", () => {
    const rects = [...stars.clusters.values()];
    for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) expect(overlaps(shrink(rects[i]), shrink(rects[j]))).toBe(false);
  });
});

describe("名字放哪", () => {
  it("第一个空着的位置就用, 用了的地方后面的名字会避开", () => {
    const taken: Rect[] = [];
    const spots = sideSpots({ x: 100, y: 100 }, 6, { x: 1, y: 0 });
    expect(firstFree(spots, 40, 10, taken)).toEqual([106, 104, "start"]);
    expect(firstFree(spots, 40, 10, taken)).toEqual([94, 104, "end"]); // 右边被占了, 换左边
    expect(firstFree(spots, 40, 10, taken)).toBeNull(); // 两边都占了: 不标
    expect(firstFree(spots, 40, 10, taken, { force: true })).toEqual([106, 104, "start"]);
  });
  it("沿半径朝外: 点在中心左边时先试左边", () => {
    expect(sideSpots({ x: 0, y: 0 }, 5, { x: -3, y: 1 })[0][2]).toBe("end");
  });
  it("超出 within 的位置不用", () => {
    const spots = sideSpots({ x: 10, y: 50 }, 4, { x: -1, y: 0 }); // 先试左边, 会出屏幕
    expect(firstFree(spots, 30, 10, [], { within: { x: 0, y: 0, w: 200, h: 100 } })?.[2]).toBe("start");
  });
  it("名字的框按对齐方式摆", () => {
    expect(labelBox([50, 20, "middle"], 20, 10)).toEqual({ x: 40, y: 10, w: 20, h: 14 });
  });
  it("截短按量出来的宽度: 中文字少一些, 英文字母多一些", () => {
    expect(truncate("短", 100, 10)).toBe("短");
    const zh = truncate("一二三四五六七八九十", 50, 10);
    const en = truncate("abcdefghijklmnopqrst", 50, 10);
    expect(zh.endsWith("…") && en.endsWith("…")).toBe(true);
    expect(textWidth(zh, 10)).toBeLessThanOrEqual(50);
    expect([...en].length).toBeGreaterThan([...zh].length);
  });
});

describe("镜头", () => {
  it("外框 + 放进一个框里居中", () => {
    const b = boundsOf([{ x: 0, y: 0, w: 10, h: 10 }, { x: 20, y: 30, w: 10, h: 10 }]);
    expect(b).toEqual({ x: 0, y: 0, w: 30, h: 40 });
    const v = fitInto(b, { x: 0, y: 0, w: 60, h: 400 });
    expect(v.k).toBe(2); // 宽先满
    expect(15 * v.k + v.x).toBe(30); // 中心对到框的中心
  });
  it("绕一点缩放: 那一点下面的内容不动, 倍数卡在范围里", () => {
    const v = { k: 1, x: 10, y: 20 };
    const z = zoomAround(v, 2, 110, 120, 0.5, 3);
    expect((110 - z.x) / z.k).toBeCloseTo((110 - v.x) / v.k);
    expect(zoomAround(v, 10, 0, 0, 0.5, 3).k).toBe(3);
  });
});

describe("graphView", () => {
  const g = (status: string, concepts = 0) => ({ status, concepts: Array.from({ length: concepts }, () => ({})) }) as never;
  it("none / building / empty / ready", () => {
    expect(graphView(g("none"))).toEqual({ kind: "none", failed: false });
    expect(graphView(g("failed"))).toEqual({ kind: "none", failed: true });
    expect(graphView(g("failed", 3))).toEqual({ kind: "ready" }); // 失败但留下了概念: 照样画
    expect(graphView(g("building", 3))).toEqual({ kind: "building" });
    expect(graphView(g("ready"))).toEqual({ kind: "empty" });
  });
});
