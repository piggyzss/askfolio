/**
 * 回答里的引用: 正文里的 [n] 变成小角标, 回答下面列出被引用的来源文档 (SourceChip).
 * 点角标或来源, 在当前页打开文档抽屉, 原文里被引用的那一段高亮 (地址带 from / to, 见 routes.document).
 *
 * 只列 "回答里真的引用了的" 来源: 检索到的段落模型不一定都用上, 没引用的列出来反而误导.
 * 例外: 模型一个 [n] 都没标 (轻量模型偶尔会忘), 但确实检索到了段落 - 就以 "Related documents"
 * 列出这些文档 (不带编号, 和 "被引用的来源" 区分开), 用户仍然能看到回答依据的是哪些文档.
 * 文档后来被删了 (历史里的回答): 角标和来源都变灰, 点不开, 悬停提示 "This document was deleted".
 */

import Link from "next/link";
import { citedNumbers } from "@/components/markdown/syntax";
import { SourceChip } from "@/components/ui/source-chip";
import { useT } from "@/components/layout/locale-provider";
import type { AnswerSource } from "@/lib/api/client";
import { routes } from "@/lib/routes";

const href = (kbId: string, s: AnswerSource) =>
  routes.document(kbId, s.doc_id, { from: s.char_start, to: s.char_end });

/** 正文里的一个角标. 编号对不上任何来源 (模型编错了) 时原样显示 [n], 不做成链接 */
export function CitationMark({ n, sources, kbId }: { n: number; sources: AnswerSource[]; kbId: string }) {
  const t = useT().ask.citations;
  const source = sources.find((s) => s.n === n);
  if (!source) return <>[{n}]</>;
  // 上标位置 (右上角): 用 relative 往上提, 而不是 vertical-align: super - 后者会把这一行撑高, 行距不齐
  const shape =
    "relative -top-[0.5em] ml-0.5 inline-grid h-3.5 min-w-3.5 place-items-center rounded-full px-[3px] font-mono text-[9px] leading-none";
  if (source.deleted) {
    return (
      <span title={t.deleted} className={`${shape} bg-ink/[0.06] text-graphite/60`}>
        {n}
      </span>
    );
  }
  return (
    <Link
      href={href(kbId, source)}
      replace
      scroll={false}
      title={source.filename}
      aria-label={t.sourceLabel(n, source.filename)}
      className={`${shape} bg-brand/10 text-brand no-underline transition hover:bg-brand/20 focus-ring`}
    >
      {n}
    </Link>
  );
}

/** 回答下面的来源文档: 只列被引用的, 按引用顺序; 一个都没引用时列检索到的文档 (每份文档一次) */
export function CitedSources({ text, sources, kbId }: { text: string; sources: AnswerSource[]; kbId: string }) {
  const t = useT().ask.citations;
  const cited = citedNumbers(text)
    .map((n) => sources.find((s) => s.n === n))
    .filter((s): s is AnswerSource => s !== undefined);
  if (cited.length === 0) {
    // 同一份文档可能有好几段, 只列一次; 链接到它的第一段
    const related = sources.filter((s, i) => sources.findIndex((o) => o.doc_id === s.doc_id) === i);
    if (related.length === 0) return null;
    return (
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-graphite">{t.related}</span>
        {related.map((s) => (
          <SourceChip key={s.doc_id} name={s.filename} deleted={s.deleted} href={href(kbId, s)} />
        ))}
      </div>
    );
  }
  return (
    <div className="flex flex-wrap gap-2">
      {cited.map((s) => (
        <SourceChip key={s.n} index={s.n} name={s.filename} deleted={s.deleted} href={href(kbId, s)} />
      ))}
    </div>
  );
}
