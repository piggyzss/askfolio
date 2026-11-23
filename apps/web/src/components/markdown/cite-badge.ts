/**
 * 出处角标 [n] 的样子: 问答回答里 (features/ask 的 CitationMark) 和学习讲解里 (features/learn 的 CitedText) 共用.
 * 上标位置 (右上角): 用 relative 往上提, 而不是 vertical-align: super - 后者会把这一行撑高, 行距不齐.
 * 这里只是形状, 颜色由调用方加 (正常 bg-brand/10 text-brand, 来源被删了是灰的).
 */
export const CITE_BADGE =
  "relative -top-[0.5em] ml-0.5 inline-grid h-3.5 min-w-3.5 place-items-center rounded-full px-[3px] font-mono text-[9px] leading-none";
