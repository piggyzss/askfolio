/**
 * Learn 的数据形状和规则 (纯函数): 章节的软状态, Next up, 自动选题型, 没做完的一轮, 状态的依据.
 * 数据来自后端 (GET /knowledge-bases/{id}/learn, 见 fromOverview); 规则有单元测试 (model.test.ts).
 * 产品上为什么这样定, 见 docs/ideas/learn/learning-loop.md 和 docs/product/design-log.md;
 * 软状态本身由后端从作答记录算出来 (services/api/app/modules/learn/graph/progress.py), 这里只用它.
 */

import type { LearnMilestone, LearnOverview, LearnSectionDetail, LearnSource } from "../api";

/**
 * 章节的软状态, 五档, 只看这一节最近的一轮 (后端 app/modules/learn/graph/progress.py 算, 这里只用):
 *   new       一次都没练过                                         灰
 *   learning  最近一轮还没做完 (正在学, 可以 Continue)               天蓝
 *   review    最近一轮做完了, 正确率不到 60% - "Needs review"        橙
 *   familiar  做完了, 60% 及以上但没全对; 或全对但题少于 5 道         绿
 *   star      做完了, 全对而且至少 5 道 - "Mastered"                金色 + 小星星
 */
export type SectionState = LearnOverview["documents"][number]["sections"][number]["state"];

/** 五档从好到差的顺序: 报告里「每一节在哪一档」的图例、分段进度条都按它排 */
export const STATE_ORDER = ["star", "familiar", "learning", "review", "new"] as const satisfies readonly SectionState[];

/** 答对率 (整数百分比); 一道都没答过是 0 */
export function accuracyPercent(right: number, answers: number): number {
  return answers > 0 ? Math.round((right / answers) * 100) : 0;
}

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

/**
 * 学习报告里程序算的几样 (网页和手机的报告页一样):
 *   percent    答对率
 *   delta      和上一份比多练了 / 多掌握了几节 (没有上一份是 null)
 *   nothingYet 有节、但一道题都还没做: 指一下下面的「下一步」(还没有任何一节时不说, 下面也没东西可指)
 *   segments   分段进度条: 每一节一段, 按 STATE_ORDER 排好
 */
export function reportFigures(report: {
  right: number;
  answers: number;
  practiced: number;
  known: number;
  sections_total: number;
  counts: Record<SectionState, number>;
  previous?: { practiced: number; known: number } | null;
}): { percent: number; delta: { practiced: number; known: number } | null; nothingYet: boolean; segments: SectionState[] } {
  const prev = report.previous;
  return {
    percent: accuracyPercent(report.right, report.answers),
    delta: prev ? { practiced: report.practiced - prev.practiced, known: report.known - prev.known } : null,
    nothingYet: report.answers === 0 && report.sections_total > 0,
    segments: STATE_ORDER.flatMap((s) => Array.from({ length: report.counts[s] }, () => s)),
  };
}

/** 章节编号: 01, 02... 目录、下一节、抽屉里都用它, 才对得上是哪一节 */
export const sectionNumber = (index: number) => String(index + 1).padStart(2, "0");

/** 回到没做完的那一轮的按钮文字: 继续 · 2/10 (answered 是答完了几题, 接着做的是下一题) */
export const continueLabel = (t: { continueAt: (n: number, total: number) => string }, u: { answered: number; total: number }) =>
  t.continueAt(u.answered + 1, u.total);

/** 练一节的按钮文字: 做完过一轮的节 (待巩固 / 熟悉 / 已掌握) 是「再练一次」, 没做完过的用调用处给的 (开始 / 练习这一节) */
export const againLabel = (t: { tryAgain: string }, state: SectionState, otherwise: string) => (isDone(state) ? t.tryAgain : otherwise);

/**
 * 学习首页的主角大卡片 (网页 Learn 首页、手机学习页的紫色大方块) 写什么:
 *   resume    有没做完的一轮: 接着做. 练的是某一节的, 那份文档和那一节还在才算 (删了就当没有);
 *             练整份文档 / 混合 / 一问 / 按报告的: 没有「哪一节」, 直接回到那一轮 (doc 是整份文档那一种才有)
 *   next      否则整个知识库的下一节 (nextUp); again = 这一节做完过一轮 (按钮写「再练一次」)
 *   caughtUp  每一节都熟了: 混在一起再练一轮
 *   none      还没有任何一节 (文档还在处理, 或都太短没切出节): 不放大卡片
 */
export type LearnHero =
  | { kind: "resume"; unfinished: NonNullable<Unfinished>; doc?: LearnDocument; section?: Section }
  | { kind: "next"; doc: LearnDocument; section: Section; again: boolean }
  | { kind: "caughtUp" }
  | { kind: "none" };

export function learnHero(documents: LearnDocument[], unfinished: Unfinished): LearnHero {
  if (unfinished) {
    const doc = documents.find((d) => d.id === unfinished.docId);
    if (unfinished.level === "section") {
      const section = doc?.sections.find((s) => s.id === unfinished.sectionId);
      if (doc && section) return { kind: "resume", unfinished, doc, section };
    } else {
      return { kind: "resume", unfinished, doc };
    }
  }
  const next = nextUp(documents, unfinished);
  if (next) return { kind: "next", ...next, again: isDone(next.section.state) };
  return documents.some((d) => d.sections.length > 0) ? { kind: "caughtUp" } : { kind: "none" };
}

/**
 * 知识库卡片上一句「学到哪了」(网页首页的知识库卡片; 规则和主角大卡片同一条 learnHero):
 *   resume      接着做 · 第几题 / 共几题
 *   notStarted  一节都还没练
 *   next        下一节: 节名
 *   caughtUp    都学会了
 * 还没有任何一节是 null (调用处按有没有文档写「还没开始 / 还没有文档」).
 * mood: 卡片上 Folio 的表情: 全部已掌握是惊喜, 练过一些是开心, 一节都没练是平静
 */
export function libraryStatus(
  documents: LearnDocument[],
  unfinished: Unfinished,
): { kind: "resume"; at: number; total: number } | { kind: "notStarted" } | { kind: "next"; section: Section } | { kind: "caughtUp" } | null {
  const hero = learnHero(documents, unfinished);
  const sections = documents.flatMap((d) => d.sections);
  if (hero.kind === "none") return null;
  if (hero.kind === "resume") return { kind: "resume", at: hero.unfinished.answered + 1, total: hero.unfinished.total };
  if (sections.every((s) => s.state === "new")) return { kind: "notStarted" };
  if (hero.kind === "next") return { kind: "next", section: hero.section };
  return { kind: "caughtUp" };
}

export function libraryMood(sections: Section[]): "wow" | "happy" | "calm" {
  if (sections.length && sections.every((s) => s.state === "star")) return "wow";
  return sections.some((s) => s.state !== "new") ? "happy" : "calm";
}

/** 学习页的文档列表 (网页 Learn 首页、手机学习页): 去掉还没有节的 (还在处理 / 太短), 按练习顺序排 (practiceOrder) */
export function learnDocumentList(documents: LearnDocument[]): LearnDocument[] {
  return practiceOrder(documents.filter((d) => d.sections.length > 0));
}

/** 首页的「今天要复习」只在有到期的复习卡片时出现 (页面上不放一块空的); 取不到「今天」也不放 */
export function hasDueReviews(today: { due_total: number } | null | undefined): boolean {
  return !!today && today.due_total > 0;
}

/** 这一题是不是最后一题 (按钮写「看结果」而不是「下一题」). 自适应的一轮题数不固定: 没有最后一题, 做完由后端决定 */
export function isLastQuestion(round: { mode?: string | null; index: number; total: number }): boolean {
  return round.mode !== "adaptive" && round.index === round.total - 1;
}

/** 自适应的一轮结束: 目标练熟了几个 (known / total), 哪些下次再看 (later 的节名). 没有目标时不显示这一行 */
export function goalsResult(goals: { status: string; title: string }[]): { known: number; total: number; later: string[] } | null {
  if (!goals.length) return null;
  return { known: goals.filter((g) => g.status === "known").length, total: goals.length, later: goals.filter((g) => g.status !== "known").map((g) => g.title) };
}

type MilestoneCopy = {
  title: { answers: (n: number) => string; days: (n: number) => string; document: (name: string | null) => string };
  line: { answers: (sections: number) => string; days: string; document: (n: number) => string };
};

/** 里程碑的大标题和一行说明 (答满几题 / 练满几天 / 练熟一份资料), 网页弹窗和手机整屏一样 */
export function milestoneText(m: LearnMilestone, t: MilestoneCopy): { title: string; line: string } {
  if (m.kind === "answers") return { title: t.title.answers(m.count), line: t.line.answers(m.stats.sections_mastered) };
  if (m.kind === "days") return { title: t.title.days(m.count), line: t.line.days };
  return { title: t.title.document(m.document_title ?? null), line: t.line.document(m.count) };
}

/** 五档的好坏 (从低到高): 没开始 < 在学 = 待巩固 < 熟悉 < 已掌握. 「升了一档」看它 */
const STATE_RANK: Record<SectionState, number> = { new: 0, learning: 1, review: 1, familiar: 2, star: 3 };

/**
 * 一轮结束页 (E2) 的结果卡写什么 (网页和手机一样):
 *   up / same / down   练的是一节, 而且知道开始前是哪一档: 升了 / 没变 / 退了
 *   now                练的是一节, 不知道开始前是哪一档 (从别处接着做的): 只说现在是哪一档
 *   none               练的不是一节 (整份文档 / 混合 / 一问 / 按报告): 不说档位
 * next: 下一档的门槛提示 (到「熟悉」要答对六成, 到「已掌握」要全对而且至少 5 题; 已掌握了就是 keep)
 */
export type RoundOutcome =
  | { kind: "up" | "same" | "down"; before: SectionState; after: SectionState; next: "familiar" | "star" | "keep" }
  | { kind: "now"; after: SectionState; next: "familiar" | "star" | "keep" }
  | { kind: "none" };

export function roundOutcome(before: SectionState | null | undefined, after: SectionState | null | undefined): RoundOutcome {
  if (!after) return { kind: "none" };
  const next = after === "star" ? "keep" : after === "familiar" ? "star" : "familiar";
  if (!before) return { kind: "now", after, next };
  const d = STATE_RANK[after] - STATE_RANK[before];
  return { kind: d > 0 ? "up" : d < 0 ? "down" : "same", before, after, next };
}

/**
 * 一个知识库今天要复习几张 (手机学习页一次看一个知识库: 紫色大方块有到期的就先复习, 2026-12-02 定稿 A2).
 * 分钟数按张数从「今天」的总分钟里分出来 (至少 1 分钟). 没有到期的 → null.
 */
export function reviewDueFor(
  today: { due_total: number; minutes: number; by_kb: { kb_id: string; due: number }[] } | null | undefined,
  kbId: string,
): { due: number; minutes: number } | null {
  const due = today?.by_kb.find((k) => k.kb_id === kbId)?.due ?? 0;
  if (!today || due <= 0) return null;
  return { due, minutes: Math.max(1, Math.round((today.minutes * due) / Math.max(1, today.due_total))) };
}

/** 复习完的小结: 记住了几张 (评分不是「忘了」), 忘了几张 (明天再来), 下一批最早什么时候到期 */
export function reviewTally(outcomes: { rating: string; next_due: string }[]): { remembered: number; forgot: number; nextDue: string | null } {
  const forgot = outcomes.filter((o) => o.rating === "again").length;
  const later = outcomes.filter((o) => o.rating !== "again").map((o) => o.next_due).sort();
  return { remembered: outcomes.length - forgot, forgot, nextDue: later[0] ?? null };
}
