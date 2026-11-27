import { describe, expect, it } from "vitest";
import { anchorOf, applyTo, compose, IDENTITY, segment, type Transform } from "./pan-zoom";

const C = { x: 200, y: 400 }; // 画面中心
/** 临时变换把屏幕上的点 p 挪到哪 */
const move = (t: Transform, p: { x: number; y: number }) => ({ x: C.x + t.s * (p.x - C.x) + t.tx, y: C.y + t.s * (p.y - C.y) + t.ty });

describe("双指缩放 + 单指拖动", () => {
  it("单指: 手指挪多少图挪多少", () => {
    const t = segment(anchorOf([{ x: 10, y: 10 }]), [{ x: 40, y: -10 }], C, 0.1, 10);
    expect(t).toEqual({ s: 1, tx: 30, ty: -20 });
  });

  it("双指: 两指中点下面的那一点跟着手指走 (不会滑走)", () => {
    const start = [{ x: 100, y: 300 }, { x: 200, y: 300 }];
    const now = [{ x: 80, y: 320 }, { x: 280, y: 320 }]; // 距离 100 → 200, 中点 (150,300) → (180,320)
    const t = segment(anchorOf(start), now, C, 0.1, 10);
    expect(t.s).toBe(2);
    expect(move(t, { x: 150, y: 300 })).toEqual({ x: 180, y: 320 });
  });

  it("倍数到头就卡住, 不会松手时才缩回去", () => {
    const t = segment(anchorOf([{ x: 0, y: 0 }, { x: 100, y: 0 }]), [{ x: 0, y: 0 }, { x: 1000, y: 0 }], C, 0.5, 3);
    expect(t.s).toBe(3);
  });

  it("一段接一段 (单指换双指): 接起来和依次做两次一样, 前一段不会再算一遍", () => {
    const a = { s: 1, tx: 30, ty: 0 };
    const b = { s: 2, tx: -10, ty: 5 };
    const p = { x: 123, y: 456 };
    expect(move(compose(a, b), p)).toEqual(move(b, move(a, p)));
    expect(compose(IDENTITY, a)).toEqual(a);
  });

  it("松手后折算进镜头: 重画出来的位置和松手前看到的一样", () => {
    const v = { k: 0.5, x: 20, y: 60 };
    const t = { s: 1.6, tx: -12, ty: 30 };
    const layoutPt = { x: 300, y: -140 };
    const shown = move(t, { x: layoutPt.x * v.k + v.x, y: layoutPt.y * v.k + v.y });
    const after = applyTo(v, t, C);
    expect(after.k).toBeCloseTo(0.8);
    expect(layoutPt.x * after.k + after.x).toBeCloseTo(shown.x);
    expect(layoutPt.y * after.k + after.y).toBeCloseTo(shown.y);
  });
});
