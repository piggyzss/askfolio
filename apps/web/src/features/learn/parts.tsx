/**
 * Learn 标签里几处共用的小零件: 文档图块, 软状态胶囊, 章节进度条, 练习范围, 带角标的讲解, 原文引用,
 * 题型的名字和图标, 对 / 再看看的小图块, 章节编号, 搜索命中的标亮.
 */

import { Fragment } from "react";
import { FileTileArt } from "@/components/illustrations/scenes";
import { BoltIcon, CardsIcon, CheckIcon, EditIcon, FileIcon, RetryIcon, SparkleIcon } from "@/components/ui/icons";
import { fileType } from "@/lib/file-types";
import { type Mode, ROUND_LENGTH, type Section, type SectionState, type Source } from "./model";

/** 三种题型: 名字, 图标, 一句说明 (一轮里的题型选择, 答过的题, 首页的题型设置都用这一份) */
export const MODES: Record<Mode, { label: string; hint: string; Icon: (p: { className?: string }) => React.ReactNode }> = {
  quick: { label: "Quick check", hint: "Pick the right answer", Icon: BoltIcon },
  explain: { label: "Explain it", hint: "Say it in your own words", Icon: EditIcon },
  cards: { label: "Flashcards", hint: "Flip and recall", Icon: CardsIcon },
};

/** 章节编号: 01, 02... 目录, Next up, 抽屉里都用它, 才对得上是哪一节 */
export const sectionNumber = (index: number) => String(index + 1).padStart(2, "0");

/** 回到没做完的那一轮的按钮文字: Continue · 2/10 */
export const continueLabel = (answered: number) => `Continue · ${answered + 1}/${ROUND_LENGTH}`;

/** 对 / 再看看: 小图块, 绿色对勾或黄色的 "再来" (不用红色叉, 不给压力) */
export function ResultMark({ right }: { right: boolean }) {
  return right ? (
    <span className="grid size-6 shrink-0 place-items-center rounded-lg bg-art-mint/35 text-ok">
      <CheckIcon className="size-3.5" />
    </span>
  ) : (
    <span className="grid size-6 shrink-0 place-items-center rounded-lg bg-art-butter/40 text-warn">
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

/**
 * 这一轮练的是什么: 一节, 一份文档, 整个知识库混合, 或者 Ask 带过来的一问.
 * 一轮和收获页都只认它, 不关心是从哪进来的
 */
export type Scope = {
  /** 范围的大小: 一节 / 一份文档 / 整个知识库混合 / Ask 带过来的一问. 混合时每道题标 "文档 · 章节", 整份文档时标章节 */
  level: "section" | "document" | "mixed" | "question";
  /** 标题: 章节名 / 文档名 / "Mixed practice" / "From your question" */
  name: string;
  /** 小字: 所在文档, 或者一句说明 */
  detail?: string;
  /** 有就画成文件图块; 没有 (混合, 从 Ask 来) 画成星星图块 */
  contentType?: string;
  /** 只练一节时: 这一节现在的软状态 (收获页显示 "Learning → Familiar") */
  state?: SectionState;
};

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

// 软状态: 和文档的状态胶囊 (StatusPill) 同一种样子 - 浅底 + 同色细边框 + 圆点.
// 四档越往上越 "好": 灰 (没开始) → 天蓝 (还在学) → 绿 (很熟了) → 金色 + 小星星 (Gold star).
// 都不用品牌紫: 紫色在全站是 "能点 / 被选中", 用来表示状态会被误读, 也会和悬停的紫色边框混在一起
// 金星这一档用小星星代替圆点 (和插画里的四角星同一个形状)
const STATES: Record<SectionState, { label: string; text: string; pill: string }> = {
  new: { label: "New", text: "text-graphite", pill: "bg-ink/[0.03] border-line" },
  learning: { label: "Learning", text: "text-state-learning", pill: "bg-state-learning/8 border-state-learning/20" },
  familiar: { label: "Familiar", text: "text-ok", pill: "bg-ok/8 border-ok/20" },
  star: { label: "Gold star", text: "text-state-star", pill: "bg-state-star-wash border-state-star-line" },
};

export function StatePill({ state }: { state: SectionState }) {
  const { label, text, pill } = STATES[state];
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${text} ${pill}`}>
      {state === "star" ? <SparkleIcon className="size-3 shrink-0" /> : <span className="size-1.5 rounded-full bg-current" />}
      {label}
    </span>
  );
}

/**
 * 一份文档的进度: 一条细进度条, 从左往右依次是 金星 → 熟了 → 还在学 的占比, 剩下的是灰色的没开始.
 * 原来是一节一格的彩色小格: 只有颜色, 不能悬停, 读不出信息, 只是装饰. 现在进度的意思写在旁边那句话里 (progressText)
 */
export function StateProgress({ sections, className = "" }: { sections: Section[]; className?: string }) {
  const share = (state: SectionState) => (sections.filter((s) => s.state === state).length / sections.length) * 100;
  return (
    <span aria-hidden="true" className={`h-1.5 overflow-hidden rounded-full bg-line ${className}`}>
      <span className="h-full bg-art-butter" style={{ width: `${share("star")}%` }} />
      <span className="h-full bg-art-mint" style={{ width: `${share("familiar")}%` }} />
      <span className="h-full bg-art-sky" style={{ width: `${share("learning")}%` }} />
    </span>
  );
}

/** 讲解里的 [n] 变成角标 (和问答回答里的引用角标同一种样子) */
export function CitedText({ text }: { text: string }) {
  const parts = text.split(/\s?\[(\d+)\]/);
  return (
    <>
      {parts.map((p, i) =>
        i % 2 === 0 ? (
          <Fragment key={i}>{p}</Fragment>
        ) : (
          <sup
            key={i}
            className="relative -top-[0.5em] ml-0.5 inline-grid h-3.5 min-w-3.5 place-items-center rounded-full bg-brand/10 px-1 align-baseline font-mono text-[9px] text-brand"
          >
            {p}
          </sup>
        ),
      )}
    </>
  );
}

/**
 * 讲解的出处: 直接引用原文里那一句, 标亮依据; 不用点开文档就看得到 "为什么".
 * 上面一行写清楚是哪份文档: 引用序号 + 文件小图块 + 文件名 (和 Ask 的来源胶囊同一种序号).
 * 现在是假数据, 文件名不是你知识库里的; 接上真数据后这一行点开就是文档抽屉里高亮的那一段
 */
export function SourceQuote({ index, source }: { index: number; source: Source }) {
  return (
    <figure className="rounded-r-xl border-l-2 border-brand bg-canvas px-4 py-3">
      <figcaption className="flex items-center gap-2 text-sm text-ink">
        <span className="grid h-4 min-w-4 place-items-center rounded-full bg-brand/10 px-1 font-mono text-[10px] text-brand">
          {index}
        </span>
        <FileIcon className="size-3.5 text-graphite" />
        <span className="truncate font-medium">{source.name}</span>
      </figcaption>
      <blockquote className="mt-1.5 text-sm leading-relaxed text-graphite">
        {source.before}
        <mark className={MARK}>{source.highlight}</mark>
        {source.after}
      </blockquote>
    </figure>
  );
}
