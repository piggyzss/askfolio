import { describe, expect, it } from "vitest";
import { browseLibraries, filterLibraries, preferredTags, rankLibraries, rankTags } from "./public-libraries";

const lib = (name: string, description: string, tags: string[], added = false) => ({ name, description, catalog: { tags }, added }) as never;
const names = (xs: { name: string }[]) => xs.map((x) => x.name);

describe("filterLibraries", () => {
  const items = [lib("Next.js 16 docs", "React framework", ["frontend"]), lib("Django 5 docs", "Python web framework", ["python", "backend"])];

  it("matches a word in the name or description, ignoring case", () => {
    expect(names(filterLibraries(items, "WEB", null))).toEqual(["Django 5 docs"]);
    expect(filterLibraries(items, " next ", null)).toHaveLength(1);
  });

  it("filters by tag, and returns everything when both are empty", () => {
    expect(filterLibraries(items, "", "python")).toHaveLength(1);
    expect(filterLibraries(items, "react", "python")).toHaveLength(0);
    expect(filterLibraries(items, "", null)).toHaveLength(2);
  });
});

describe("ranking by About you", () => {
  const tags = ["frontend", "backend", "python", "writing", "english", "knowledge"];

  it("puts the tags that fit first, the rest keep their order", () => {
    expect(rankTags(tags, preferredTags({ role: "explorer", detail: "languages" }))).toEqual(["english", "writing", "knowledge", "frontend", "backend", "python"]);
    expect(rankTags(tags, preferredTags({ role: "worker", detail: "developer" })).slice(0, 3)).toEqual(["frontend", "backend", "python"]);
    expect(rankTags(tags, preferredTags(null))).toEqual(tags);
  });

  it("falls back to the role when the detail is other or missing", () => {
    expect(preferredTags({ role: "student", detail: null })[0]).toBe("knowledge");
    expect(preferredTags({ role: "worker", detail: "other" })[0]).toBe("writing");
  });

  it("keeps added libraries first, then the ones that fit", () => {
    const items = [lib("Next.js", "", ["frontend"]), lib("VOA", "", ["english"]), lib("Python", "", ["python"], true)];
    expect(names(rankLibraries(items, preferredTags({ role: "explorer", detail: "languages" })))).toEqual(["Python", "VOA", "Next.js"]);
  });
});

describe("browseLibraries", () => {
  it("ranks by the learner profile, then filters", () => {
    const list = { items: [{ id: "a", name: "Alpha", description: "", catalog: { tags: ["x"] } }], tags: ["x", "y"] } as never;
    const out = browseLibraries(list, null, "zzz", null);
    expect(out.items).toEqual([]);
    expect(out.tags).toEqual(["x", "y"]);
  });
});
