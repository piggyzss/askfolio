"use client";

/**
 * Learn 首页: 回答 "我现在该练什么?" - 只有一个主角.
 * 信息架构见 docs/product/design-log.md 的 "每一层只回答一个问题".
 *
 *   顶上一块    没做完的一轮 → Continue; 否则整个知识库的 Next up (和文档页同一条规则) → Start; 都熟了 → 混合练习
 *   一行灰字    "or mix questions from all your documents": 混合练习, 降成次要入口
 *   你的文档    只用来浏览: 两列卡片 (色块 + 表情跟着状态的 Folio + 状态胶囊 + 进度一句话 + 细进度条), 点进去是文档页
 *   齿轮       题型设置弹窗 (自动 / 总是某一种). 开始之前不用选题型: 系统按掌握程度安排; 一轮开始后不能换 (题目一次出好)
 */

import { FolioFaceArt, LearnArt } from "@/components/illustrations/scenes";
import type { ArtColor, Mood } from "@/components/illustrations/parts";
import { useLocale, useT } from "@/components/layout/locale-provider";
import { formatRelative } from "@askfolio/core/format";
import { Button, mutedLinkClasses } from "@/components/ui/button";
import { ChevronRightIcon, SparkleIcon } from "@/components/ui/icons";
import type { Dictionary } from "@askfolio/core/locales";
import { documentState, type LearnDocument, nextUp, ROUND_LENGTH, type SectionState, type TypePreference, type Unfinished, progressText } from "@askfolio/core/learn";
import { againLabel, type Scope, StartLabel, StatePill, StateProgress } from "./parts";
import { QuestionTypes } from "./question-types";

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

export function LearnHome({
  documents,
  unfinished,
  preference,
  onPreferenceChange,
  onStart,
  onPractice,
  onOpen,
  onResume,
}: {
  documents: LearnDocument[];
  /** 上次没做完的一轮 (没有就是 null) */
  unfinished: Unfinished;
  preference: TypePreference;
  onPreferenceChange: (p: TypePreference) => void;
  /** 开始一轮 (混合练习) */
  onStart: (scope: Scope) => void;
  /** 练一节 (是没做完的那一轮就接着做) */
  onPractice: (doc: LearnDocument, sectionId: string) => void;
  /** 打开一份文档 */
  onOpen: (docId: string) => void;
  /** 回到没做完的一轮 (练的不是某一节时: 整份文档, 混合, Ask 带来的一问) */
  onResume: () => void;
}) {
  const t = useT().learn;
  const locale = useLocale();
  const hero = heroOf(documents, unfinished, t, (iso) => formatRelative(iso, locale));
  const mixed = mixedScope(t);

  return (
    <div className="p-4 md:p-6">
      {/* 唯一的主角: 没做完的一轮, 或者 Next up, 都熟了就是混合练习. 光晕只垫在插画后面 (不压在文字下) */}
      <section className="flex flex-col gap-4 rounded-2xl bg-brand-wash p-4 sm:flex-row sm:items-center sm:gap-5 sm:py-3 sm:pr-5 sm:pl-2">
        <div className="relative w-28 shrink-0 self-center sm:self-auto">
          <div aria-hidden="true" className="absolute inset-2 aura opacity-60" />
          <LearnArt className="relative w-full" />
        </div>
        <div className="min-w-0 flex-1 text-center sm:text-left">
          <p className="font-mono text-xs text-brand">{hero.eyebrow}</p>
          <h2 className="mt-1 truncate text-xl tracking-[-0.01em] text-ink">{hero.title}</h2>
          <p className="mt-0.5 truncate text-sm text-graphite">{hero.detail}</p>
        </div>
        <Button
          size="sm"
          className="group/start relative self-center"
          onClick={() =>
            hero.resume ? onResume() : hero.practice ? onPractice(hero.practice.doc, hero.practice.sectionId) : onStart(mixed)
          }
        >
          <StartLabel>{hero.action}</StartLabel>
        </Button>
      </section>

      {/* 混合练习: 次要入口, 一行灰字链接 (都熟了时它已经是上面的主按钮) */}
      {(hero.practice || hero.resume) && (
        <button type="button" onClick={() => onStart(mixed)} className={`mt-3 ml-1 text-sm ${mutedLinkClasses}`}>
          {t.home.mix}
        </button>
      )}

      <div className="mt-7 flex items-center justify-between gap-3">
        <h3 className="text-sm font-medium text-ink">{t.home.documents}</h3>
        <QuestionTypes value={preference} onChange={onPreferenceChange} />
      </div>
      <ul className="mt-3 grid gap-3 sm:grid-cols-2">
        {documents.map((doc, i) => (
          <li key={doc.id}>
            <DocumentCard doc={doc} color={CARD_COLORS[i % CARD_COLORS.length]} onOpen={() => onOpen(doc.id)} />
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * 首页主角那一块写什么: 没做完的一轮 → Continue; 否则整个知识库的 Next up → Start; 都熟了 → 混合练习.
 * practice: 点按钮练哪一节 (没有 = 混合练习)
 */
function heroOf(documents: LearnDocument[], unfinished: Unfinished, t: Dictionary["learn"], when: (iso: string) => string) {
  const resumeDoc = unfinished && documents.find((d) => d.id === unfinished.docId);
  const resumeSection = resumeDoc && resumeDoc.sections.find((s) => s.id === unfinished.sectionId);
  if (unfinished && resumeDoc && resumeSection) {
    return {
      eyebrow: t.home.unfinished(when(unfinished.when)),
      title: resumeSection.title,
      detail: t.home.unfinishedDetail(resumeDoc.title, unfinished.answered + 1, ROUND_LENGTH),
      action: t.home.continue,
      practice: { doc: resumeDoc, sectionId: resumeSection.id },
      resume: false,
    };
  }
  // 没做完的一轮练的是整份文档 / 混合 / 一问: 没有 "哪一节", 直接回到那一轮
  if (unfinished && unfinished.level !== "section") {
    const title = resumeDoc ? resumeDoc.title : unfinished.level === "question" ? t.scope.fromQuestion : t.scope.mixed;
    return {
      eyebrow: t.home.unfinished(when(unfinished.when)),
      title,
      detail: t.home.unfinishedDetail(resumeDoc ? t.scope.wholeDocument : t.scope.mixedDetail, unfinished.answered + 1, ROUND_LENGTH),
      action: t.home.continue,
      practice: undefined,
      resume: true,
    };
  }
  const next = nextUp(documents, unfinished);
  if (next) {
    return {
      eyebrow: t.home.nextUp,
      title: next.section.title,
      detail: t.home.nextUpDetail(next.doc.title),
      // 做完过但待巩固的节: 再练一次
      action: againLabel(t, next.section.state, t.home.start),
      practice: { doc: next.doc, sectionId: next.section.id },
      resume: false,
    };
  }
  return {
    eyebrow: t.home.caughtUp,
    title: t.home.caughtUpTitle,
    detail: t.home.caughtUpDetail,
    action: t.home.practice,
    practice: undefined,
    resume: false,
  };
}

// 卡片的颜色按顺序轮流 (art-* 粉彩色, 两种模式不变): 色块和 Folio 同一个颜色, 都调淡 (原色太跳, 和白卡片不和谐).
// Folio 用很淡的一档 (pale), 色块再淡一档
const CARD_COLORS = ["lilac", "sky", "butter", "mint"] as const satisfies ArtColor[];
type CardColor = (typeof CARD_COLORS)[number];
const BLOB: Record<CardColor, string> = {
  lilac: "bg-art-lilac/10",
  sky: "bg-art-sky/12",
  butter: "bg-art-butter/15",
  mint: "bg-art-mint/12",
};
// Folio 的表情跟着这份文档的状态: 没开始 → 平静, 在学 / 熟了 → 微笑, 金星 → 惊喜 (旁边一颗小金星)
const MOODS: Record<SectionState, Mood> = { new: "calm", learning: "happy", review: "happy", familiar: "happy", star: "wow" };

/**
 * 一份文档的卡片 (和首页知识库卡片同一种手法: 右上角斜着一块淡色的色块, 上面站着插画).
 * 不写文档类型 (MD / PDF): 学的是内容, 不是文件格式. 右边是 Folio, 它的表情就在说 "这份学到哪了".
 * 悬停卡片 (group/folio): 表情不换, 只动细节 - 嘴巴大一点, 眼睛亮一点, 腮红深一点 (parts.tsx 的 Folio)
 */
function DocumentCard({ doc, color, onOpen }: { doc: LearnDocument; color: CardColor; onOpen: () => void }) {
  const t = useT().learn;
  const state = documentState(doc);
  return (
    <button
      type="button"
      onClick={onOpen}
      className="group group/folio relative block w-full overflow-hidden rounded-2xl border border-line bg-surface p-4 text-left transition hover:border-brand/50 focus-ring"
    >
      <span aria-hidden="true" className={`absolute -top-2 -right-3.5 size-30 -rotate-[14deg] rounded-3xl ${BLOB[color]}`} />
      <span aria-hidden="true" className="absolute top-3 right-5 rotate-[8deg] transition-transform duration-300 group-hover:-translate-y-1">
        <FolioFaceArt mood={MOODS[state]} color={color} pale className="w-14" />
      </span>
      {state === "star" && <SparkleIcon className="absolute top-2.5 right-3 size-4 text-state-star" />}
      <span className="relative block">
        <span className="block max-w-[62%] text-base font-medium text-ink">{doc.title}</span>
        <span className="mt-1.5 block">
          <StatePill state={state} />
        </span>
        <span className="mt-5 flex items-center justify-between text-sm text-graphite">
          {progressText(doc.sections, t.progress)}
          <ChevronRightIcon className="size-3.5 transition-transform group-hover:translate-x-0.5" />
        </span>
        <StateProgress sections={doc.sections} className="mt-1.5 flex" />
      </span>
    </button>
  );
}

