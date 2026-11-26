import { describe, expect, it } from "vitest";
import { pageAt } from "./pdf-pages";

describe("pageAt", () => {
  // 3 页: 第 1 页从 0 开始, 第 2 页从 100 开始, 第 3 页从 250 开始
  const pages = [0, 100, 250];

  it("finds the page a position falls on", () => {
    expect(pageAt(pages, 0)).toBe(1);
    expect(pageAt(pages, 99)).toBe(1);
    expect(pageAt(pages, 100)).toBe(2);
    expect(pageAt(pages, 9999)).toBe(3);
  });

  it("skips pages without text (their start equals the next page's)", () => {
    // 第 2 页是整页的图: 起点和第 3 页相同, 位置 100 应该落到第 3 页
    expect(pageAt([0, 100, 100], 100)).toBe(3);
  });
});
