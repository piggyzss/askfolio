/**
 * 回答的简单排版 (纯函数, 有单元测试 markdown.test.ts): 模型的回答是 Markdown, 原样显示会满屏 ** 和 *.
 * 只认最常见的几样, 够回答用: 标题 (# ), 无序列表 (- / * / •), 有序列表 (1. / 1)), 段落; 列表前面的缩进算层级 (level, 每 2 个空格一层, 最多 2 层); 行内的 **加粗**, `代码`, [n] 出处角标
 * (角标怎么认在 @askfolio/core/citations, 和网页同一条; 代码里的 [1] 不算).
 * 连着的几个角标之间插一个普通空格, 不然底色连成一片.
 * LaTeX 公式 ($…$ 这些) 先转成普通文字 (CO₂, →, ²), 规则在 @askfolio/core/math, 和网页同一条.
 */

import { CITE_MARK, CITE_TEXT } from "@askfolio/core/citations";
import { plainMath } from "@askfolio/core/math";

export type Inline = { kind: "text" | "bold" | "code"; text: string } | { kind: "cite"; n: number } | { kind: "gap" };
export type Line =
  | { kind: "heading"; parts: Inline[] }
  | { kind: "bullet"; level: number; parts: Inline[] }
  | { kind: "ordered"; level: number; marker: string; parts: Inline[] }
  | { kind: "para"; parts: Inline[] }
  | { kind: "blank" };

export function inline(text: string): Inline[] {
  const out: Inline[] = [];
  for (const piece of text.split(new RegExp(String.raw`(\*\*[^*]+\*\*|` + "`[^`]+`|" + CITE_TEXT + ")"))) {
    if (!piece) continue;
    const cite = new RegExp(`^${CITE_MARK.source}$`).exec(piece);
    if (cite) {
      if (out.at(-1)?.kind === "cite") out.push({ kind: "gap" });
      out.push({ kind: "cite", n: Number(cite[1]) });
    } else if (/^\*\*[^*]+\*\*$/.test(piece)) out.push({ kind: "bold", text: piece.slice(2, -2) });
    else if (/^`[^`]+`$/.test(piece)) out.push({ kind: "code", text: piece.slice(1, -1) });
    else out.push({ kind: "text", text: piece });
  }
  return out;
}

/** 回答里真正引用到的出处编号: 和角标同一套规则 (代码里的 [1] 不算) */
export function citedNumbers(text: string): Set<number> {
  const out = new Set<number>();
  for (const line of lines(text)) if (line.kind !== "blank") for (const p of line.parts) if (p.kind === "cite") out.add(p.n);
  return out;
}

const level = (indent: string) => Math.min(2, Math.floor(indent.replace(/\t/g, "  ").length / 2));

export function lines(text: string): Line[] {
  const out: Line[] = [];
  for (const raw of plainMath(text).split("\n")) {
    const line = raw.trimEnd();
    if (!line.trim()) {
      if (out.length && out.at(-1)?.kind !== "blank") out.push({ kind: "blank" });
      continue;
    }
    const heading = /^#{1,6}\s+(.*)$/.exec(line);
    const bullet = /^(\s*)[-*•]\s+(.*)$/.exec(line);
    const ordered = /^(\s*)(\d+)[.)]\s+(.*)$/.exec(line);
    // 缩进的层级: 制表符算 2 个空格, 每 2 个空格一层
    if (heading) out.push({ kind: "heading", parts: inline(heading[1]) });
    else if (bullet) out.push({ kind: "bullet", level: level(bullet[1]), parts: inline(bullet[2]) });
    else if (ordered) out.push({ kind: "ordered", level: level(ordered[1]), marker: `${ordered[2]}.`, parts: inline(ordered[3]) });
    else out.push({ kind: "para", parts: inline(line) });
  }
  while (out.at(-1)?.kind === "blank") out.pop();
  return out;
}
