import { describe, expect, it } from "vitest";
import { resolveKbTab } from "./kb-tab";

describe("resolveKbTab: 打开知识库时停在哪个标签", () => {
  it("地址里的 ?tab= 优先", () => {
    expect(resolveKbTab("learn", "ask", false)).toBe("learn");
    expect(resolveKbTab("documents", undefined, false)).toBe("documents");
  });

  it("没有 ?tab= 就用上次停的标签", () => {
    expect(resolveKbTab(undefined, "learn", false)).toBe("learn");
  });

  it("认不出来的值当作没有", () => {
    expect(resolveKbTab("graph", "learn", false)).toBe("learn");
    expect(resolveKbTab("graph", "nope", false)).toBe("ask");
  });

  it("第一次来: 空知识库先去上传, 有文档就去提问", () => {
    expect(resolveKbTab(undefined, undefined, true)).toBe("documents");
    expect(resolveKbTab(undefined, undefined, false)).toBe("ask");
  });
});
