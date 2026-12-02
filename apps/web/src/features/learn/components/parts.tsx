/**
 * Learn 标签里几处共用的小零件: 文档图块, 软状态胶囊, 章节进度条, 练习范围, 带角标的讲解, 原文引用,
 * 题型的名字和图标, 对 / 再看看的小图块, 章节编号, 搜索命中的标亮.
 */

import { splitCitations } from "@askfolio/core/citations";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Fragment } from "react";
import { CITE_BADGE } from "@/components/markdown/cite-badge";
import { FileTileArt } from "@/components/illustrations/scenes";
import { Medal } from "@/components/illustrations/star";
import { ArrowRightIcon, BoltIcon, CardsIcon, CheckIcon, EditIcon, FileIcon, RetryIcon, SparkleIcon } from "@/components/ui/icons";
import { useT } from "@/components/layout/locale-provider";
import { Pill } from "@/components/ui/pill";
import { fileType } from "@/lib/file-types";
import { routes } from "@/lib/routes";
import { plainQuote } from "@askfolio/core/citations";
import { type Mode, type Section, type SectionState, type Source } from "@askfolio/core/learn";

/** 三种题型的图标 (一轮里的题型选择, 答过的题, 首页的题型设置都用这一份). 名字和一句说明在 locales 的 learn.modes */
export const MODES: Record<Mode, { Icon: (p: { className?: string }) => React.ReactNode }> = {
  quick: { Icon: BoltIcon },
  explain: { Icon: EditIcon },
  cards: { Icon: CardsIcon },
};

/** 对 / 再看看: 小图块, 绿色对勾或黄色的 "再来" (不用红色叉, 不给压力) */
export function ResultMark({ right }: { right: boolean }) {
  return right ? (
    <span className="grid size-6 shrink-0 place-items-center rounded-lg bg-art-mint/35 text-ok">
      <CheckIcon className="size-3.5" />
    </span>
  ) : (
    <span className="grid size-6 shrink-0 place-items-center rounded-lg bg-cream text-warn">
      <RetryIcon className="size-3.5" />
    </span>
  );
}

/** 标亮的颜色 (原文里的依据, 搜索命中的字) */
const MARK = "rounded bg-brand/15 px-0.5 text-ink";

/** 文字里搜到的那一段标亮 (不分大小写; query 已经是小写) */
export function Highlight({ text, query }: { text: string; query: string }) {
  const at = query ? text.toLowerCase().indexOf(query) : -1;
  if (at < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, at)}
      <mark className={MARK}>{text.slice(at, at + query.length)}</mark>
      {text.slice(at + query.length)}
    </>
  );
}

/** 文档图块: 和文档列表同一种 (浅色底 + 写着扩展名的小文件); 没有文档时是淡紫底的星星 */
export function ScopeTile({ contentType, size = "md" }: { contentType?: string; size?: "md" | "lg" }) {
  const box = size === "lg" ? "size-11 rounded-xl" : "size-10 rounded-xl";
  if (!contentType) {
    return (
      <span className={`grid shrink-0 place-items-center bg-brand/10 text-brand ${box}`}>
        <SparkleIcon className="size-4" />
      </span>
    );
  }
  const type = fileType(contentType);
  return (
    <span aria-hidden="true" className={`grid shrink-0 place-items-center ${type.tile} ${box}`}>
      <FileTileArt ext={type.ext} color={type.color} className="w-6" />
    </span>
  );
}

// 软状态胶囊 (样子是通用的 Pill, 和文档的状态胶囊一样).
// 五档: 灰 (没开始) · 天蓝 (正在学) · 橙 (待巩固) · 绿 (熟悉) · 金色 + 奖章 (已掌握).
// 都不用品牌紫: 紫色在全站是 "能点 / 被选中", 用来表示状态会被误读, 也会和悬停的紫色边框混在一起
// 已掌握这一档用奖章代替圆点 (不用星星: 星星是额度, docs/ideas/platform/stars.md)
// 名字在 locales 的 learn.states
const STATES: Record<SectionState, string> = {
  new: "text-graphite bg-ink/[0.03] border-line",
  learning: "text-state-learning bg-state-learning/8 border-state-learning/20",
  review: "text-state-review bg-state-review/8 border-state-review/25",
  familiar: "text-ok bg-ok/8 border-ok/20",
  star: "text-state-mastered bg-state-mastered-wash border-state-mastered-line",
};

export function StatePill({ state }: { state: SectionState }) {
  const label = useT().learn.states[state];
  return (
    <Pill className={STATES[state]} mark={state === "star" ? <Medal className="size-3.5" /> : undefined}>
      {label}
    </Pill>
  );
}

/**
 * 一份文档的进度: 一条细进度条, 从左往右依次是 已掌握 → 熟悉 → 待巩固 → 正在学 的占比, 剩下的是灰色的没开始.
 * 进度的意思写在旁边那句话里 (progressText), 进度条只给一个直观的比例
 */
export function StateProgress({ sections, className = "" }: { sections: Section[]; className?: string }) {
  const share = (state: SectionState) => (sections.filter((s) => s.state === state).length / sections.length) * 100;
  return (
    // 每一档的颜色是 tokens 的 progress-* (手机端的分段条同一套)
    <span aria-hidden="true" className={`h-1.5 overflow-hidden rounded-full bg-progress-new ${className}`}>
      <span className="h-full bg-progress-mastered" style={{ width: `${share("star")}%` }} />
      <span className="h-full bg-progress-familiar" style={{ width: `${share("familiar")}%` }} />
      <span className="h-full bg-progress-review" style={{ width: `${share("review")}%` }} />
      <span className="h-full bg-progress-learning" style={{ width: `${share("learning")}%` }} />
    </span>
  );
}

/** 讲解里的 [n] 变成角标 (怎么认在 @askfolio/core/citations; 样子和问答回答里的引用角标一样) */
export function CitedText({ text }: { text: string }) {
  return (
    <>
      {splitCitations(text).map((p, i) =>
        "cite" in p ? (
          <sup key={i} className={`${CITE_BADGE} bg-brand/10 text-brand`}>
            {p.cite}
          </sup>
        ) : (
          <Fragment key={i}>{p.text}</Fragment>
        ),
      )}
    </>
  );
}

/**
 * 开始按钮的文字 + 悬停时出现的箭头 ("点了就开始"). 按钮要带 group/start 和 relative.
 * 按钮宽度始终不变 (文字两边多留一点空), 悬停时只动 transform 和透明度: 文字往左让一点, 箭头从左边滑进右侧留出的空里.
 * 不动宽度: 改宽度会让整行重新排版, 看起来一顿一顿的
 */
export function StartLabel({ children }: { children: React.ReactNode }) {
  return (
    <>
      <span className="px-2 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/start:-translate-x-2.5">
        {children}
      </span>
      <ArrowRightIcon className="absolute right-3 size-3.5 -translate-x-1.5 opacity-0 transition-[translate,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/start:translate-x-0 group-hover/start:opacity-100" />
    </>
  );
}

/**
 * 讲解的出处: 直接引用原文里那一句, 标亮依据; 不用点开文档就看得到 "为什么".
 * 上面一行写清楚是哪份文档: 引用序号 + 文件小图块 + 文件名 (和 Ask 的来源胶囊同一种序号).
 * 知道这一句在文档里的位置时, 整块可以点: 打开文档抽屉, 高亮这一句 (和回答的引用点同一个入口, ?doc=&from=&to=).
 * 文档抽屉盖在上面, 不关下面的章节抽屉 / 这一轮: 关掉文档就回到原处
 */
export function SourceQuote({ index, source }: { index: number; source: Source }) {
  // Learn 只在知识库页上: 知识库 id 从地址里取, 不用一层层传下来
  const kbId = useParams<{ id: string }>().id;
  const { doc_id: docId, char_start: from, char_end: to } = source;
  const quote = (
    <figure className="rounded-r-xl border-l-2 border-brand bg-canvas px-4 py-3 transition-colors group-hover/quote:bg-brand-wash">
      <figcaption className="flex items-center gap-2 text-sm text-ink">
        <span className="grid h-4 min-w-4 place-items-center rounded-full bg-brand/10 px-1 font-mono text-[10px] text-brand">
          {index}
        </span>
        <FileIcon className="size-3.5 text-graphite" />
        <span className="truncate font-medium">{source.name}</span>
      </figcaption>
      <blockquote className="mt-1.5 text-sm leading-relaxed text-graphite">
        {plainQuote(source.before).trimStart()}
        <mark className={MARK}>{plainQuote(source.highlight)}</mark>
        {plainQuote(source.after).trimEnd()}
      </blockquote>
    </figure>
  );
  if (!kbId || !docId || from == null || to == null) return quote;
  return (
    <Link href={routes.document(kbId, docId, { from, to })} replace scroll={false} className="group/quote block rounded-r-xl focus-ring">
      {quote}
    </Link>
  );
}
