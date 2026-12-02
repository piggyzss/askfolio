import { describe, expect, it } from "vitest";
import { citedSources, plainQuote, splitCitations } from "./citations";

describe("splitCitations", () => {
  it("splits text and citation marks, eating one space before a mark", () => {
    expect(splitCitations("先看这里 [1][2]，再看 [3]。")).toEqual([{ text: "先看这里" }, { cite: 1 }, { cite: 2 }, { text: "，再看" }, { cite: 3 }, { text: "。" }]);
  });

  it("only one- or two-digit marks are citations", () => {
    expect(splitCitations("第 [100] 页")).toEqual([{ text: "第 [100] 页" }]);
  });
});

describe("plainQuote", () => {
  it("strips Markdown marks and joins lines with spaces", () => {
    expect(plainQuote("# Guide\n\n## Topic 0\n\nSee **this** and `code`.")).toBe("Guide Topic 0 See this and code.");
  });
});

describe("citedSources", () => {
  const s = (n: number, doc_id: string) => ({ n, doc_id });
  const sources = [s(1, "a"), s(2, "a"), s(3, "b")];
  it("lists cited sources in citation order", () => {
    expect(citedSources([3, 1, 9], sources)).toEqual({ kind: "cited", sources: [s(3, "b"), s(1, "a")] });
  });
  it("falls back to retrieved documents, one per document", () => {
    expect(citedSources([], sources)).toEqual({ kind: "related", sources: [s(1, "a"), s(3, "b")] });
    expect(citedSources([], [])).toBeNull();
  });
});
