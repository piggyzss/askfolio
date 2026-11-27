/**
 * 原文查看的排版规则 (纯函数, 有单元测试 source-blocks.test.ts; 手机的文档详情和网页的文档查看器共用):
 *   toBlocks      把规范文本 (索引用的那份) 切成一块块: 空行分段; Markdown 里单独一行的 # 标题自成一块,
 *                 ``` 包起来的代码块自成一块 (中间有空行也不拆开)
 *   citedSpan     回答引用的区间 [a, b) 碰到了哪几块: 这几块完整地框进引用卡片 (句子不被拆开),
 *                 卡片里真正被引用的那几个字再标深一点. 标题不算 (区间常常从章节标题开始, 标题留在卡片外面),
 *                 除非区间里只有标题
 *   sectionTitle  卡片前面最近的那个标题 (底部「出处在某某这一节」用)
 * 下标都是 JS 字符串下标 (UTF-16); 后端的码点区间先用 @askfolio/core/offsets 换过来.
 */

export type Block =
  | { kind: "heading"; level: number; title: string; start: number; end: number }
  | { kind: "text"; start: number; end: number }
  | { kind: "code"; start: number; end: number };

const HEADING = /^(#{1,6})\s+(.+)$/;
const FENCE = /^\s*```/;

export function toBlocks(text: string, markdown: boolean): Block[] {
  const blocks: Block[] = [];
  let para: { start: number; end: number } | null = null;
  const close = () => {
    if (para) blocks.push({ kind: "text", ...para });
    para = null;
  };
  let code: { start: number; end: number } | null = null;
  let at = 0;
  for (const line of text.split("\n")) {
    const start = at;
    const end = at + line.length;
    at = end + 1;
    // 代码块: 从 ``` 到下一个 ```, 整个算一块 (包括两行 ```, 显示时再去掉)
    if (markdown && (code || FENCE.test(line))) {
      if (!code) {
        close();
        code = { start, end };
      } else {
        code.end = end;
        if (FENCE.test(line)) {
          blocks.push({ kind: "code", ...code });
          code = null;
        }
      }
      continue;
    }
    if (!line.trim()) {
      close();
      continue;
    }
    const h = markdown ? HEADING.exec(line) : null;
    if (h) {
      close();
      blocks.push({ kind: "heading", level: h[1].length, title: h[2].trim(), start, end });
      continue;
    }
    if (para) para.end = end;
    else para = { start, end };
  }
  close();
  if (code) blocks.push({ kind: "code", ...code }); // 没写结尾的 ``` : 到文末都算代码
  return blocks;
}

/** 区间碰到的块: [第一块, 最后一块] (下标, 含两端); 一块都没碰到返回 null */
export function citedSpan(blocks: Block[], a: number, b: number): [number, number] | null {
  const hit = (k: Block) => k.start < b && k.end > a;
  let idx = blocks.flatMap((k, i) => (k.kind !== "heading" && hit(k) ? [i] : []));
  if (!idx.length) idx = blocks.flatMap((k, i) => (hit(k) ? [i] : []));
  return idx.length ? [idx[0], idx[idx.length - 1]] : null;
}

/** 第 i 块前面最近的标题 */
export function sectionTitle(blocks: Block[], i: number): string | null {
  for (let k = i; k >= 0; k--) {
    const block = blocks[k];
    if (block.kind === "heading") return block.title;
  }
  return null;
}
