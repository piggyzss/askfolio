/**
 * 看原文时一块文字怎么排版 (纯函数, 有单元测试 format.test.ts): 把 Markdown 的记号变成格式, 记号本身不显示.
 *   行     列表 (- / * / • 换成圆点, 1. 保留数字), 引用 (> 变成左边一条竖线), 其余是普通段落
 *   行内   **加粗** 和 `代码`: 去掉星号和反引号, 字本身加粗 / 用等宽字体
 *   代码块 ``` 那两行不显示, 中间每一行原样 (等宽字体)
 *
 * 为什么不先把记号删掉再排: 出处的高亮是按「在原文里第几个字」算的 (和后端的区间一一对应).
 * 所以每一小段 (Run) 都记着自己在原文里的位置 [start, end), 显示时拿它和引用区间比, 去掉的记号不会让高亮错位.
 * 下标是 JS 字符串下标 (UTF-16), 和 blocks.ts 一样.
 */

export type Run = { text: string; start: number; end: number; bold?: boolean; code?: boolean };
export type Line = { kind: "para" | "bullet" | "ordered" | "quote" | "code"; marker?: string; runs: Run[] };

const LIST = /^(\s*)([-*•+]|\d{1,3}[.)])\s+/;
const QUOTE = /^\s*>\s?/;
const FENCE = /^\s*```/;
const INLINE = /\*\*([^*\n]+)\*\*|`([^`\n]+)`/g;

/** text[start, end) 这一块排成几行. markdown = false (纯文本) 时每行原样, 不认任何记号 */
export function formatBlock(text: string, start: number, end: number, markdown: boolean, code = false): Line[] {
  const lines: Line[] = [];
  let at = start;
  for (const raw of text.slice(start, end).split("\n")) {
    const lineStart = at;
    at += raw.length + 1;
    if (code) {
      if (!FENCE.test(raw)) lines.push({ kind: "code", runs: [{ text: raw, start: lineStart, end: lineStart + raw.length, code: true }] });
      continue;
    }
    if (!markdown) {
      lines.push({ kind: "para", runs: [{ text: raw, start: lineStart, end: lineStart + raw.length }] });
      continue;
    }
    const list = LIST.exec(raw);
    const quote = !list && QUOTE.exec(raw);
    const prefix = list ? list[0].length : quote ? quote[0].length : 0;
    const runs = inlineRuns(raw.slice(prefix), lineStart + prefix);
    if (list) {
      const ordered = /\d/.test(list[2]);
      lines.push({ kind: ordered ? "ordered" : "bullet", marker: ordered ? list[2] : "•", runs });
    } else {
      lines.push({ kind: quote ? "quote" : "para", runs });
    }
  }
  return lines;
}

/** 一行里的 **加粗** 和 `代码`: 记号去掉, 每段记着在原文里的位置 */
function inlineRuns(line: string, offset: number): Run[] {
  const runs: Run[] = [];
  let last = 0;
  for (const m of line.matchAll(INLINE)) {
    const i = m.index ?? 0;
    if (i > last) runs.push({ text: line.slice(last, i), start: offset + last, end: offset + i });
    const inner = m[1] ?? m[2];
    const innerStart = offset + i + (m[1] !== undefined ? 2 : 1);
    runs.push({ text: inner, start: innerStart, end: innerStart + inner.length, ...(m[1] !== undefined ? { bold: true } : { code: true }) });
    last = i + m[0].length;
  }
  if (last < line.length) runs.push({ text: line.slice(last), start: offset + last, end: offset + line.length });
  return runs;
}

/** 一段 Run 和引用区间 [a, b) 的交叠: 切成 前 / 中 (标深) / 后 三截 (空的那截不要) */
export function splitByMark(run: Run, a: number, b: number): { text: string; marked: boolean }[] {
  const from = Math.max(run.start, Math.min(run.end, a));
  const to = Math.max(run.start, Math.min(run.end, b));
  const cut = (s: number, e: number) => run.text.slice(s - run.start, e - run.start);
  return [
    { text: cut(run.start, from), marked: false },
    { text: cut(from, to), marked: true },
    { text: cut(to, run.end), marked: false },
  ].filter((p) => p.text);
}
