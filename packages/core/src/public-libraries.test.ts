import { describe, expect, it } from "vitest";
import { filterLibraries } from "./public-libraries";

const lib = (name: string, description: string, tags: string[]) => ({ name, description, catalog: { tags } }) as never;

describe("filterLibraries", () => {
  const items = [lib("Next.js 16 docs", "React framework", ["frontend"]), lib("Django 5 docs", "Python web framework", ["python", "backend"])];

  it("matches a word in the name or description, ignoring case", () => {
    expect(filterLibraries(items, "WEB", null).map((i: { name: string }) => i.name)).toEqual(["Django 5 docs"]);
    expect(filterLibraries(items, " next ", null)).toHaveLength(1);
  });

  it("filters by tag, and returns everything when both are empty", () => {
    expect(filterLibraries(items, "", "python")).toHaveLength(1);
    expect(filterLibraries(items, "react", "python")).toHaveLength(0);
    expect(filterLibraries(items, "", null)).toHaveLength(2);
  });
});
