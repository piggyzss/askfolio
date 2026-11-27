import { describe, expect, it } from "vitest";
import { toBlocks } from "@askfolio/core/source-blocks";
import { formatBlock, splitByMark } from "./format";

describe("看原文的排版", () => {
  it("列表换成圆点 / 数字, 加粗和代码去掉记号, 位置还对得上原文", () => {
    const text = "- 用 **useState** 存状态\n2. 调 `setCount`";
    const [bullet, ordered] = formatBlock(text, 0, text.length, true);
    expect(bullet.kind).toBe("bullet");
    expect(bullet.runs.map((r) => r.text)).toEqual(["用 ", "useState", " 存状态"]);
    const bold = bullet.runs[1];
    expect(bold.bold).toBe(true);
    expect(text.slice(bold.start, bold.end)).toBe("useState"); // 去掉了 ** 但位置还是原文里的
    expect(ordered).toMatchObject({ kind: "ordered", marker: "2." });
    const code = ordered.runs[1];
    expect(code.code).toBe(true);
    expect(text.slice(code.start, code.end)).toBe("setCount");
  });

  it("纯文本不认记号", () => {
    const text = "- **不是列表**";
    expect(formatBlock(text, 0, text.length, false)[0]).toMatchObject({ kind: "para", runs: [{ text }] });
  });

  it("代码块: ``` 那两行不显示, 中间有空行也是同一块", () => {
    const text = "前一段\n\n```js\nconst a = 1;\n\nconst b = 2;\n```\n后一段";
    const blocks = toBlocks(text, true);
    expect(blocks.map((b) => b.kind)).toEqual(["text", "code", "text"]);
    const code = blocks[1];
    const lines = formatBlock(text, code.start, code.end, true, true);
    expect(lines.map((l) => l.runs[0].text)).toEqual(["const a = 1;", "", "const b = 2;"]);
  });

  it("引用区间切出标深的那一截", () => {
    const run = { text: "useState", start: 10, end: 18 };
    expect(splitByMark(run, 13, 100)).toEqual([
      { text: "use", marked: false },
      { text: "State", marked: true },
    ]);
  });
});
