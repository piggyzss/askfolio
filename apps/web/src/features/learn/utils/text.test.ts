import { describe, expect, it } from "vitest";
import { plainQuote } from "@askfolio/core/citations";
import { sectionNumber } from "./text";

describe("章节编号", () => {
  it("两位数, 从 01 开始", () => {
    expect(sectionNumber(0)).toBe("01");
    expect(sectionNumber(11)).toBe("12");
  });
});

// plainQuote 的规则在共享包; Learn 的出处卡片 (parts.tsx) 直接用它, 这里留一条守住 Learn 依赖的行为
describe("出处的原文", () => {
  it("去掉 Markdown 符号, 换行并成空格", () => {
    expect(plainQuote("# Guide\n\n## Topic 0\n\nSee **this** and `code`.")).toBe("Guide Topic 0 See this and code.");
  });
});
