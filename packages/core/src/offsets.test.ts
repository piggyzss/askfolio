import { describe, expect, it } from "vitest";
import { codePointLength, utf16Index } from "./offsets";

describe("码点区间 → JS 下标", () => {
  it("没有 emoji 时两种计数一样", () => {
    expect(utf16Index("hello", 3)).toBe(3);
    expect(codePointLength("hello")).toBe(5);
  });

  it("emoji 后面的位置要往后挪", () => {
    const text = "ok 😀 done";
    // 😀 是 1 个码点, 但占 2 个 UTF-16 单元: "done" 在 Python 里是 [5, 9), 在 JS 里是 [6, 10)
    expect(codePointLength(text)).toBe(9);
    expect(text.length).toBe(10);
    expect(text.slice(utf16Index(text, 5), utf16Index(text, 9))).toBe("done");
    // 直接用码点区间去截就错位了
    expect(text.slice(5, 9)).not.toBe("done");
  });

  it("超出文本时停在末尾", () => {
    expect(utf16Index("ab", 5)).toBe(2);
  });
});
