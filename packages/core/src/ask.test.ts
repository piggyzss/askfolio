import { describe, expect, it } from "vitest";
import { suggestionGroup, suggestionGroups } from "./ask";

describe("建议问题", () => {
  const fallback = [["a", "b", "c"], ["d"]];
  it("三个一组, 没有就用通用的", () => {
    expect(suggestionGroups(["1", "2", "3", "4"], fallback)).toEqual([["1", "2", "3"], ["4"]]);
    expect(suggestionGroups([], fallback)).toBe(fallback);
  });
  it("「换一批」轮换", () => {
    expect(suggestionGroup(fallback, 0)).toEqual(["a", "b", "c"]);
    expect(suggestionGroup(fallback, 3)).toEqual(["d"]);
    expect(suggestionGroup([], 1)).toEqual([]);
  });
});
