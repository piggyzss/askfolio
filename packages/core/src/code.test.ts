import { describe, expect, it } from "vitest";
import { codeColorOf, codeLanguage, fenceLanguage } from "./code";

describe("code highlighting rules", () => {
  it("normalizes language names", () => {
    expect([codeLanguage("py"), codeLanguage("JavaScript"), codeLanguage("rust"), codeLanguage(undefined)]).toEqual(["python", "js", "rust", "text"]);
  });
  it("maps prism token types to a color, innermost first", () => {
    expect(codeColorOf(["keyword"])).toBe("keyword");
    expect(codeColorOf(["function", "punctuation"])).toBe("punctuation");
    expect(codeColorOf(["plain"])).toBeNull();
  });
  it("reads the language after a fence", () => {
    expect([fenceLanguage("```python"), fenceLanguage("  ``` js"), fenceLanguage("```")]).toEqual(["python", "js", null]);
  });
});
