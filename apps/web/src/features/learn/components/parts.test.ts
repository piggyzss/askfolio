import { describe, expect, it } from "vitest";
import { plainQuote } from "./parts";

describe("出处的原文", () => {
  it("去掉 Markdown 符号, 换行并成空格", () => {
    expect(plainQuote("# Guide\n\n## Topic 0\n\nSee **this** and `code`.")).toBe("Guide Topic 0 See this and code.");
  });
});
