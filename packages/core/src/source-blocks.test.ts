import { describe, expect, it } from "vitest";
import { citedSpan, sectionTitle, toBlocks } from "./source-blocks";

const DOC = "# Hooks\n\n## useState\n\nuseState gives state.\nIt returns a pair.\n\n## useEffect\nuseEffect runs after render.";

describe("source blocks", () => {
  it("splits paragraphs on blank lines and keeps heading lines on their own", () => {
    const blocks = toBlocks(DOC, true);
    expect(blocks.map((b) => (b.kind === "heading" ? `h${b.level}:${b.title}` : DOC.slice(b.start, b.end)))).toEqual([
      "h1:Hooks",
      "h2:useState",
      "useState gives state.\nIt returns a pair.",
      "h2:useEffect",
      "useEffect runs after render.",
    ]);
  });

  it("plain text has no headings", () => {
    expect(toBlocks("# not a heading\nmore", false).map((b) => b.kind)).toEqual(["text"]);
  });

  it("a citation starting at the section heading frames only the paragraphs it touches", () => {
    const blocks = toBlocks(DOC, true);
    const a = DOC.indexOf("## useState");
    const b = DOC.indexOf("It returns") + 3; // 停在一句话中间
    expect(citedSpan(blocks, a, b)).toEqual([2, 2]);
    expect(sectionTitle(blocks, 2)).toBe("useState");
  });

  it("a citation across two sections spans every block in between", () => {
    const blocks = toBlocks(DOC, true);
    expect(citedSpan(blocks, DOC.indexOf("It returns"), DOC.indexOf("runs"))).toEqual([2, 4]);
  });

  it("only headings in range: frame the headings", () => {
    const blocks = toBlocks(DOC, true);
    expect(citedSpan(blocks, 0, 3)).toEqual([0, 0]);
    expect(citedSpan(blocks, DOC.length + 5, DOC.length + 9)).toBeNull();
  });
});
