/**
 * 回答 / 讲解里的出处角标 [n]: 怎么认, 网页和手机 App 共用一条规则
 * (各写一个正则就会对不上: 认不认 [123], 前面的空格算不算, 代码里的 [1] 算不算).
 *
 *   CITE_MARK       [1] ~ [99] (带捕获组, 拿编号). 用在 Markdown 渲染时: 只对普通文字节点用它, 代码里的 [1] (比如 arr[1]) 不会进来
 *   CITE_TEXT       同一条规则的正则文字, 不带捕获组: 拼进别的正则用
 *   splitCitations  纯文字 (不是 Markdown, 比如讲解, 学习报告里的一句) 拆成「文字 / 角标」一段一段;
 *                   角标前面的一个空格吃掉 (「见原文 [1]」角标贴着字)
 */

export const CITE_MARK = /\[(\d{1,2})\]/g;

/** 同一条规则, 不带捕获组: 拼进别的正则 (比如和 **加粗** 一起 split) 时用, 不会多切出一段数字 */
export const CITE_TEXT = String.raw`\[\d{1,2}\]`;

export type CitePart = { text: string } | { cite: number };

export function splitCitations(text: string): CitePart[] {
  const out: CitePart[] = [];
  let last = 0;
  for (const m of text.matchAll(CITE_MARK)) {
    const start = m.index ?? 0;
    // 角标前面的一个空格不要
    const before = text.slice(last, start).replace(/\s$/, "");
    if (before) out.push({ text: before });
    out.push({ cite: Number(m[1]) });
    last = start + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}
