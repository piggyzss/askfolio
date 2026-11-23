/**
 * 一轮练习的范围 (Scope) 和几种范围怎么拼出来: 一节, 一份文档, 整个知识库混合, 学习报告.
 * 纯数据, 不碰界面: 首页、文档页、一轮、收获页都用它.
 */

import type { Dictionary } from "@askfolio/core/locales";
import { isKnown, type LearnDocument, type SectionState, type Unfinished } from "@askfolio/core/learn";

/**
 * 这一轮练的是什么: 一节, 一份文档, 整个知识库混合, 或者 Ask 带过来的一问.
 * 一轮和收获页都只认它, 不关心是从哪进来的
 */
export type Scope = {
  /** 范围的大小: 一节 / 一份文档 / 整个知识库混合 / Ask 带过来的一问 / 学习报告 (自适应). 混合时每道题标 "文档 · 章节", 整份文档时标章节 */
  level: "section" | "document" | "mixed" | "question" | "report";
  /** 标题: 章节名 / 文档名 / "Mixed practice" / "From your question" (后两个按当前语言) */
  name: string;
  /** 小字: 所在文档, 或者一句说明 */
  detail?: string;
  /** 有就画成文件图块; 没有 (混合, 从 Ask 来) 画成星星图块 */
  contentType?: string;
  /** 只练一节时: 这一节现在的软状态 (收获页显示 "Learning → Familiar") */
  state?: SectionState;
  /** 给后端的: 练哪份文档 / 哪一节 (后端的 section_id) / Ask 带过来的哪一问 */
  documentId?: string;
  sectionId?: string;
  question?: string;
  /** 从学习报告开的自适应的一轮: 目标取自哪份报告 */
  reportId?: string;
};

/** 一节的练习范围 */
export function sectionScope(doc: LearnDocument, sectionId: string): Scope {
  const section = doc.sections.find((s) => s.id === sectionId) ?? doc.sections[0];
  return {
    level: "section",
    name: section.title,
    detail: doc.title,
    contentType: doc.contentType,
    state: section.state,
    documentId: doc.id,
    sectionId: section.id,
  };
}

/** 练整份文档的范围 */
export const documentScope = (doc: LearnDocument, t: Dictionary["learn"]): Scope => ({
  level: "document",
  name: doc.title,
  detail: t.scope.wholeDocument,
  contentType: doc.contentType,
  documentId: doc.id,
});

/** 混合练习的范围 (名字按当前语言) */
export const mixedScope = (t: Dictionary["learn"]): Scope => ({ level: "mixed", name: t.scope.mixed, detail: t.scope.mixedDetail });
/** 从学习报告开的自适应的一轮 (报告页「按这份报告练一轮」); 接着做时没有 reportId (目标已经在这一轮里了) */
export const reportScope = (t: Dictionary["learn"], reportId?: string): Scope => ({
  level: "report",
  name: t.scope.fromReport,
  detail: t.scope.fromReportDetail,
  reportId,
});

/** 回到没做完的一轮时, 头部写什么 (练的是一节 / 整份文档 / 混合 / 一问) */
export function resumeScope(documents: LearnDocument[], unfinished: NonNullable<Unfinished>, t: Dictionary["learn"]): Scope {
  const doc = documents.find((d) => d.id === unfinished.docId);
  if (doc && unfinished.sectionId) return sectionScope(doc, unfinished.sectionId);
  if (doc) return documentScope(doc, t);
  if (unfinished.level === "question") return { level: "question", name: t.scope.fromQuestion };
  if (unfinished.level === "report") return reportScope(t);
  return mixedScope(t);
}

/**
 * 收获页的 "下一步": 练的是某一节时, 推荐同一份文档里后面第一个还没熟的节; 其他情况推荐混合练习
 */
export function nextAfter(documents: LearnDocument[], scope: Scope, t: Dictionary["learn"]): { label: string; scope: Scope } | undefined {
  const doc = documents.find((d) => d.id === scope.documentId);
  if (doc && scope.sectionId) {
    const at = doc.sections.findIndex((s) => s.id === scope.sectionId);
    const next = doc.sections.slice(at + 1).find((s) => !isKnown(s.state));
    if (next) return { label: t.summary.next(next.title), scope: sectionScope(doc, next.id) };
  }
  if (scope.level === "mixed") return undefined;
  return { label: t.scope.mixed, scope: mixedScope(t) };
}

/** 一节出自哪: "文档名 · 节名" (每道题上标出处) */
export function whereOf(documents: LearnDocument[], sectionId: string) {
  for (const doc of documents) {
    const section = doc.sections.find((s) => s.id === sectionId);
    if (section) return { doc: doc.title, section: section.title };
  }
  return undefined;
}
