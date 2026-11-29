import { describe, expect, it } from "vitest";
import { parseFrontmatter, readingMinutes } from "./frontmatter";

describe("parseFrontmatter", () => {
  it("reads the fields and the body", () => {
    const { meta, body } = parseFrontmatter(
      `---\ntitle: "Active Recall: Why It Works"\ndescription: Short summary\ndate: 2026-11-29\n---\n\nFirst paragraph.\n`,
    );
    expect(meta).toEqual({ title: "Active Recall: Why It Works", description: "Short summary", date: "2026-11-29" });
    expect(body).toBe("First paragraph.");
  });

  it("rejects a file without a header or with a missing field", () => {
    expect(() => parseFrontmatter("No header")).toThrow(/frontmatter/);
    expect(() => parseFrontmatter("---\ntitle: A\ndate: 2026-11-29\n---\nBody")).toThrow(/description/);
    expect(() => parseFrontmatter("---\ntitle: A\ndescription: B\ndate: Nov 29\n---\nBody")).toThrow(/YYYY-MM-DD/);
  });
});

describe("readingMinutes", () => {
  it("rounds to whole minutes, at least one", () => {
    expect(readingMinutes("one two three")).toBe(1);
    expect(readingMinutes(Array(690).fill("word").join(" "))).toBe(3);
  });
});
