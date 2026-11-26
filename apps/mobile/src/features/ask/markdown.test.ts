import { describe, expect, it } from "vitest";
import { citedNumbers, inline, lines } from "./markdown";

describe("answer markdown", () => {
  it("reads bullets with bold and citations", () => {
    const [first] = lines("* **核心概念**：打包流程 [1]。");
    expect(first.kind).toBe("bullet");
    expect(first.kind === "bullet" && first.parts).toEqual([
      { kind: "bold", text: "核心概念" },
      { kind: "text", text: "：打包流程 " },
      { kind: "cite", n: 1 },
      { kind: "text", text: "。" },
    ]);
  });

  it("puts a gap between citations that sit next to each other", () => {
    expect(inline("方案[1][2][3]").map((p) => p.kind)).toEqual(["text", "cite", "gap", "cite", "gap", "cite"]);
  });

  it("headings, ordered items, collapsed blank lines", () => {
    expect(lines("## 小结\n\n\n1. 第一步\n2) 第二步\n\n").map((l) => l.kind)).toEqual(["heading", "blank", "ordered", "ordered"]);
  });

  it("an unfinished **bold** while streaming stays as text", () => {
    expect(inline("这是 **还没写完")).toEqual([{ kind: "text", text: "这是 **还没写完" }]);
  });

  it("cited numbers ignore [n] inside code", () => {
    expect([...citedNumbers("用 `arr[1]` 取第二个 [2]，见 [3]")]).toEqual([2, 3]);
  });
});

describe("formulas", () => {
  it("LaTeX in an answer becomes plain text, citations still work", () => {
    expect(lines(String.raw`It makes $\text{O}_2$ [1].`)).toEqual([{ kind: "para", parts: [{ kind: "text", text: "It makes O₂ " }, { kind: "cite", n: 1 }, { kind: "text", text: "." }] }]);
  });

  it("keeps the nesting of list items", () => {
    const out = lines("- Common loaders:\n  - babel-loader [1]\n  - css-loader\n1. first\n   2. inner");
    expect(out.map((l) => (l.kind === "bullet" || l.kind === "ordered" ? l.level : -1))).toEqual([0, 1, 1, 0, 1]);
  });
});
