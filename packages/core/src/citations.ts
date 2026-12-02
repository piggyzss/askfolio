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

/**
 * 出处的原文是规范文本里切出来的一段 (Markdown), 前后文常常带着标题的 #, 加粗的 **, 代码的 `.
 * 引用里只要文字: 去掉这些符号, 换行和连续空白并成一个空格 (高亮的那句同样处理, 才对得上)
 */
export const plainQuote = (text: string) =>
  text
    .replace(/^#{1,6}[ \t]+/gm, "")
    .replace(/\*\*|__|`/g, "")
    .replace(/\s+/g, " ");

/**
 * 回答下面列哪些出处 (网页和手机一样). numbers: 回答里引用到的编号, 按第一次出现的顺序
 * (各端从自己渲染用的 Markdown 解析里取: 代码里的 [1] 不算引用).
 *   cited    只列被引用的, 按引用顺序
 *   related  一个都没引用: 列检索到的文档, 每份文档一次 (链接到它的第一段), 前面写「相关文档」
 *   null     什么都没有
 */
export function citedSources<S extends { n: number; doc_id: string }>(
  numbers: Iterable<number>,
  sources: S[],
): { kind: "cited" | "related"; sources: S[] } | null {
  const cited = [...numbers].map((n) => sources.find((s) => s.n === n)).filter((s): s is S => s !== undefined);
  if (cited.length) return { kind: "cited", sources: cited };
  const related = sources.filter((s, i) => sources.findIndex((o) => o.doc_id === s.doc_id) === i);
  return related.length ? { kind: "related", sources: related } : null;
}
