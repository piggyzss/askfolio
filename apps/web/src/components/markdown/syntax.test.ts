import { describe, expect, it } from "vitest";
import { citedNumbers, splitMarkdownBlocks } from "./syntax";

describe("citedNumbers", () => {
  it("按第一次出现的顺序, 不重复", () => {
    expect(citedNumbers("A [2]. B [1][2]. C [3].")).toEqual([2, 1, 3]);
  });

  it("代码块和行内代码里的 [n] 不算引用", () => {
    const text = "用 `arr[1]` 取值 [2].\n\n```js\nconst x = a[3];\n```";
    expect(citedNumbers(text)).toEqual([2]);
  });

  it("没写完的代码块 (流式到一半) 里也不算", () => {
    expect(citedNumbers("说明 [1]\n\n```py\nx = y[4]")).toEqual([1]);
  });
});

describe("splitMarkdownBlocks", () => {
  it("在空行处切成顶层的块", () => {
    expect(splitMarkdownBlocks("Hello [1].\n\nSecond.\n\n## Title\nText")).toEqual([
      "Hello [1].",
      "Second.",
      "## Title\nText",
    ]);
  });

  it("代码块里的空行不切", () => {
    const code = "```js\nconst a = 1;\n\nconst b = 2;\n```";
    expect(splitMarkdownBlocks(`Intro\n\n${code}\n\nAfter`)).toEqual(["Intro", code, "After"]);
  });

  it("列表项之间的空行不切: 切开会变成两个列表, 编号重新开始", () => {
    expect(splitMarkdownBlocks("1. one\n\n2. two\n\n3. three\n\nDone")).toEqual(["1. one\n\n2. two\n\n3. three", "Done"]);
  });

  it("缩进的续行和前面是同一块", () => {
    expect(splitMarkdownBlocks("- a\n\n  continued\n\nEnd")).toEqual(["- a\n\n  continued", "End"]);
  });

  it("拼回去 (块之间补空行) 内容不变", () => {
    const text = "# T\n\nPara one.\n\n- x\n- y\n\n```\ncode\n\nmore\n```\n\nLast";
    expect(splitMarkdownBlocks(text).join("\n\n")).toBe(text);
  });
});
