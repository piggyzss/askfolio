import { describe, expect, it } from "vitest";
import { splitCitations } from "./citations";

describe("splitCitations", () => {
  it("splits text and citation marks, eating one space before a mark", () => {
    expect(splitCitations("先看这里 [1][2]，再看 [3]。")).toEqual([{ text: "先看这里" }, { cite: 1 }, { cite: 2 }, { text: "，再看" }, { cite: 3 }, { text: "。" }]);
  });

  it("only one- or two-digit marks are citations", () => {
    expect(splitCitations("第 [100] 页")).toEqual([{ text: "第 [100] 页" }]);
  });
});
