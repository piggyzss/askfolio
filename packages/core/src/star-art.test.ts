import { describe, expect, it } from "vitest";
import { BIG_STAR, rightOf, roundedStar } from "./star-art";

describe("star art", () => {
  it("the rounded star is the pointed star grown by the round", () => {
    const pts = roundedStar(50, 54, 40, 25, 8);
    const ys = pts.map((p) => p[1]);
    const xs = pts.map((p) => p[0]);
    // 顶尖在 y = 14, 往外包 8 → 最高点 6
    expect(Math.min(...ys)).toBeCloseTo(6, 1);
    // 左右对称
    expect(Math.min(...xs) + Math.max(...xs)).toBeCloseTo(100, 1);
  });

  it("the shade is only the right half", () => {
    const half = rightOf(roundedStar(50, 54, 40, 25, 8), 50);
    expect(Math.min(...half.map((p) => p[0]))).toBeCloseTo(50, 5);
    expect(BIG_STAR.shade.startsWith("M")).toBe(true);
  });
});
