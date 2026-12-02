/**
 * Learn 的数据形状和规则 (纯函数): 章节的软状态, Next up, 自动选题型, 没做完的一轮, 状态的依据.
 * 数据来自后端 (GET /knowledge-bases/{id}/learn, 见 fromOverview); 规则有单元测试 (model.test.ts).
 * 产品上为什么这样定, 见 docs/ideas/learn/learning-loop.md 和 docs/product/design-log.md;
 * 软状态本身由后端从作答记录算出来 (services/api/app/modules/learn/graph/progress.py), 这里只用它.
 */

import type { LearnOverview, LearnSectionDetail, LearnSource } from "../api";

/**
 * 章节的软状态, 五档, 只看这一节最近的一轮 (后端 app/modules/learn/graph/progress.py 算, 这里只用):
 *   new       一次都没练过                                         灰
 *   learning  最近一轮还没做完 (正在学, 可以 Continue)               天蓝
 *   review    最近一轮做完了, 正确率不到 60% - "Needs review"        橙
 *   familiar  做完了, 60% 及以上但没全对; 或全对但题少于 5 道         绿
 *   star      做完了, 全对而且至少 5 道 - "Mastered"                金色 + 小星星
 */
export type SectionState = LearnOverview["documents"][number]["sections"][number]["state"];

/** 算 "熟了" 的两档: Next up 和混合练习都跳过它们 */
export const isKnown = (state: SectionState) => state === "familiar" || state === "star";

/** 做完过一轮的三档 (不管好坏): 再练这一节的按钮是 "Try again", 不是 "Practice" */
export const isDone = (state: SectionState) => state === "review" || isKnown(state);

/**
 * 学习单位: 文档 → 章节 (见 docs/ideas/learn/learning-loop.md 第三节).
 * 章节: Markdown / Word 直接用前一两级标题; PDF / 纯文本没有标题时由模型切节起名 (对应原文的一段, 连续不重叠).
 * 每份文档 5–12 节; 太短的文档不分节, 整份算一节.
 */
export type Section = {
  /** "文档 id:节的序号" (后端的 section_id) */
  id: string;
  title: string;
  /** 答过的题在打开章节抽屉时才取 (loadSectionAction) */
  state: SectionState;
};

export type LearnDocument = {
  id: string;
  /** 文档里的第一个大标题, 没有才用文件名 */
  title: string;
  contentType: string;
  sections: Section[];
};

/** 一份文档的软状态: 每节都是已掌握 → 已掌握; 都熟了 → 很熟了; 有练过的 → 还在学 (文档这一层不细分); 一节都没练过 → 没看过 */
export function documentState(doc: LearnDocument): SectionState {
  if (doc.sections.every((s) => s.state === "star")) return "star";
  if (doc.sections.every((s) => isKnown(s.state))) return "familiar";
  if (doc.sections.some((s) => s.state !== "new")) return "learning";
  return "new";
}

/**
 * 学习页「你的文档」的顺序: 最该练的在前 —— 还在学的 → 还没开始的 → 熟了的 → 已掌握. 同一档里保持原来的顺序 (上传顺序).
 * 文档多的时候只先显示前几份, 这样露出来的基本就是接下来要练的.
 */
const PRACTICE_ORDER: Record<SectionState, number> = { learning: 0, review: 0, new: 1, familiar: 2, star: 3 };

export function practiceOrder(docs: LearnDocument[]): LearnDocument[] {
  return docs
    .map((doc, i) => ({ doc, i, rank: PRACTICE_ORDER[documentState(doc)] }))
    .sort((a, b) => a.rank - b.rank || a.i - b.i)
    .map((x) => x.doc);
}

/**
 * 讲解的出处: 文件名 + 原文里的一句 (highlight 是这句里要标亮的那一段).
 * doc_id + char_start / char_end: 那一句在文档里的位置, 有就能点开文档抽屉高亮它 (后端没找到位置时为空)
 */
export type Source = LearnSource;

export type Mode = "quick" | "explain" | "cards";

/** 一轮默认的题数: 10 题 (够练出一点感觉, 又不会太累). 设置里能改成 5 / 15 / 20 (后端的学习设置);
 *  每一轮的 total 会带回来, 显示「第几题 / 共几题」用 total, 这个常量只是旧数据的兜底 */
export const ROUND_LENGTH = 10;

/** 后端的题目种类 → 题型 */
export const modeOfKind = { choice: "quick", explain: "explain", card: "cards" } as const satisfies Record<string, Mode>;

/** 首页角落的设置: 自动 (默认) 或者总是用某一种 */
export type TypePreference = "auto" | Mode;

/**
 * 最近一轮没做完的 (首页的 Continue). 练的是一节时 docId / sectionId 都有; 练整份文档只有 docId; 混合都没有.
 * when: 上次答题的时间 (ISO), 显示时换成 "2 days ago"
 */
export type Unfinished = {
  roundId: string;
  /** report: 从学习报告开的自适应的一轮 (每一步由模型决定, 见 docs/ideas/agent/adaptive-tutor.md) */
  level: "section" | "document" | "mixed" | "question" | "report";
  docId: string | null;
  sectionId: string | null;
  answered: number;
  /** 这一轮一共几道 (每轮题数在设置里能改, 各轮可能不一样) */
  total: number;
  when: string;
} | null;

/** 没做完的那一轮是不是就在这一节 (是就返回它: Continue 要知道答到第几题) */
export function unfinishedAt(unfinished: Unfinished, docId: string, sectionId: string): Unfinished {
  return unfinished && unfinished.docId === docId && unfinished.sectionId === sectionId ? unfinished : null;
}

/**
 * 一份文档里 "下一节" (Next up 的规则, 简单两条, 见 docs/ideas/learn/learning-loop.md):
 *   1. 这份文档里有没做完的一轮 → 那一节 (Continue)
 *   2. 否则按文档顺序第一个还没熟的节 (New, Learning 或 Needs review)
 * 都熟了就没有 (undefined). 不看答对比例, 不看时间: 练薄弱处交给混合练习
 */
export function nextSection(doc: LearnDocument, unfinished: Unfinished): { section: Section; resume: boolean } | undefined {
  if (unfinished && unfinished.docId === doc.id) {
    const section = doc.sections.find((s) => s.id === unfinished.sectionId);
    if (section) return { section, resume: true };
  }
  const section = doc.sections.find((s) => !isKnown(s.state));
  return section && { section, resume: false };
}

/**
 * 首页的 Next up: 同一条规则, 范围是整个知识库. 先还在学的文档, 再没看过的;
 * 跳过没做完的那一轮 (它在 Continue 里, 有它时首页的主角就是 Continue)
 */
export function nextUp(docs: LearnDocument[], unfinished: Unfinished): { doc: LearnDocument; section: Section } | undefined {
  const order: SectionState[] = ["learning", "new"];
  for (const doc of [...docs].sort((a, b) => order.indexOf(documentState(a)) - order.indexOf(documentState(b)))) {
    const next = nextSection(doc, unfinished);
    if (next && !next.resume) return { doc, section: next.section };
  }
  return undefined;
}

/** 进度那句话的文案 (从 locales 的 learn.progress 传进来, 这里不依赖语言) */
export type ProgressCopy = {
  all: (n: number) => string;
  notStarted: (n: number) => string;
  some: (known: number, n: number, review: number) => string;
};

/** 进度写成一句话: Not started · 9 sections / 5 of 12 sections known · 3 need review / All 6 sections known */
export function progressText(sections: Section[], copy: ProgressCopy): string {
  const known = sections.filter((s) => isKnown(s.state)).length;
  const review = sections.filter((s) => s.state === "review").length;
  const n = sections.length;
  if (known === n) return copy.all(n);
  if (sections.every((s) => s.state === "new")) return copy.notStarted(n);
  return copy.some(known, n, review);
}

/** 后端的总览 → 界面用的文档 / 章节 / 没做完的一轮 */
export function fromOverview(overview: LearnOverview): {
  documents: LearnDocument[];
  unfinished: Unfinished;
  preference: TypePreference;
} {
  const documents = overview.documents.map((d) => ({
    id: d.id,
    title: d.title,
    contentType: d.content_type,
    sections: d.sections.map((s) => ({ id: s.id, title: s.title, state: s.state})),
  }));
  const u = overview.unfinished;
  const unfinished: Unfinished = u && {
    roundId: u.round_id,
    level: u.level,
    docId: u.document_id ?? null,
    sectionId: u.section_id ?? null,
    answered: u.answered,
    total: u.total ?? ROUND_LENGTH,
    when: u.updated_at,
  };
  return { documents, unfinished, preference: overview.preference ?? "auto" };
}

export type ReasonCopy = {
  new: string;
  /** 正在做的一轮: 到现在答对几道 */
  learning: (right: number, total: number) => string;
  /** 做完了没全对 (Needs review / Familiar) */
  scored: (right: number, total: number, date: string) => string;
  /** 做完了全对 (Familiar 题少 / Mastered) */
  allRight: (total: number, date: string) => string;
};

/**
 * 状态胶囊旁的一句依据 (章节抽屉): 只看最近一轮 (和后端算软状态的规则一样).
 *   learning  "In progress · 2 of 3 right so far"
 *   review / familiar  "4 of 10 right last time · Nov 14"      全对  "All 10 right last time · Nov 14"
 */
export function stateReason(
  state: SectionState,
  past: LearnSectionDetail["past"],
  copy: ReasonCopy,
  formatDay: (iso: string) => string,
): string {
  // past 按时间倒序: 第一道的轮次就是最近一轮
  const latest = past[0];
  if (state === "new" || !latest) return copy.new;
  const inRound = past.filter((q) => q.round_id === latest.round_id);
  const right = inRound.filter((q) => q.right).length;
  const total = inRound.length;
  if (state === "learning") return copy.learning(right, total);
  const day = formatDay(latest.answered_at);
  return right === total ? copy.allRight(total, day) : copy.scored(right, total, day);
}

/**
 * 全对通关的彩蛋: 一轮做完而且每题都对 (自适应的一轮也一样看 right / total).
 * 网页在收获页上弹一张卡, 手机整屏冲出来; 场景每次随机挑一个 (动图在 apps/web/public/assets/celebrate/ 和 apps/mobile/assets/celebrate/).
 */
export const CELEBRATIONS = ["hula", "beach", "disco", "pool", "icecream"] as const;
export type Celebration = (typeof CELEBRATIONS)[number];

export function isPerfectRound(summary: { right: number; total: number } | null | undefined): boolean {
  return !!summary && summary.total > 0 && summary.right === summary.total;
}

export function pickCelebration(random: () => number = Math.random): Celebration {
  return CELEBRATIONS[Math.min(CELEBRATIONS.length - 1, Math.floor(random() * CELEBRATIONS.length))];
}

/**
 * 学习报告顶部的大字结论 (网页和手机的报告页一样):
 *   比上一份多掌握了几节 → 「比上次多掌握了 4 节」(gained > 0, 插画里 Folio 是惊喜脸)
 *   没有上一份 / 没进步、但掌握了一些 → 「已掌握 12 / 20 节」
 *   一节都没掌握 → 「从第一节开始练吧」
 */
export function reportHeadline(
  report: { known: number; sections_total: number; previous?: { known: number } | null },
  copy: { more: (n: number) => string; known: (known: number, total: number) => string; start: string },
): { text: string; gained: number } {
  const gained = report.previous ? report.known - report.previous.known : 0;
  const text = gained > 0 ? copy.more(gained) : report.known > 0 ? copy.known(report.known, report.sections_total) : copy.start;
  return { text, gained };
}
