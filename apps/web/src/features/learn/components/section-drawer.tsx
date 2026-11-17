"use client";

/**
 * 章节抽屉: 回答 "这一节我掌握得怎样?" (文档页点一节, 从右边滑出; 目录留在后面, 关上回到原处).
 * 桌面上抽屉只用来看, 不开练: 练是 "换个地方做事", 在目录那一行悬停时出现的 Practice (doc-view.tsx).
 * 否则点了要先关抽屉再换页面, 两次跳转. 手机上抽屉铺满全屏 (像换了一页), 没有悬停: 底部一条 Practice / Continue.
 *
 *   头部      章节名; "Section 03 of 12 · 文档名"; ‹ › 上一节 / 下一节 (连着翻), ×
 *   状态      状态胶囊 + 一句依据 (2 of 3 right last time · Nov 14)
 *   原文      默认只露开头一两句, "Read the whole section" 在原地展开整节 (不再开第二个抽屉); 关键词 · 几分钟读完; "Ask about this section"
 *   答过的题   每题对 / 错, 哪天, 什么题型; 点开看当时的讲解和出处
 */

import { KbTabLink } from "@/components/layout/kb-nav";
import { useT } from "@/components/layout/locale-provider";
import { useState } from "react";
import { Button, mutedLinkClasses } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { IconButton } from "@/components/ui/icon-button";
import { ChevronLeftIcon, ChevronRightIcon } from "@/components/ui/icons";
import { pastQuestions, questionsFor, stateReason } from "../utils/mock";
import { type LearnDocument, type Section, type Unfinished, unfinishedAt } from "../utils/model";
import { CitedText, continueLabel, ResultMark, sectionNumber, SourceQuote, StatePill } from "./parts";

export function SectionDrawer({
  doc,
  sectionId,
  askAbout,
  unfinished,
  onNavigate,
  onClose,
  onPractice,
}: {
  doc: LearnDocument;
  /** 打开的是哪一节; null = 抽屉关着 */
  sectionId: string | null;
  askAbout: (text: string) => string;
  /** 上一节 / 下一节 */
  onNavigate: (sectionId: string) => void;
  onClose: () => void;
  unfinished: Unfinished;
  /** 练这一节 (是没做完的那一轮就接着做). 按钮只在手机上出现 */
  onPractice: (sectionId: string) => void;
}) {
  const t = useT().learn;
  // 关上的动画播完前还要显示内容: 记住最后打开的那一节
  const [last, setLast] = useState(sectionId);
  if (sectionId && sectionId !== last) setLast(sectionId);
  const id = sectionId ?? last;
  const index = Math.max(0, doc.sections.findIndex((s) => s.id === id));
  const section = doc.sections[index];
  const prev = doc.sections[index - 1];
  const next = doc.sections[index + 1];
  const resume = unfinishedAt(unfinished, doc.id, section.id);
  const stepper = (
    <>
      <IconButton label={t.drawer.previous} disabled={!prev} onClick={() => prev && onNavigate(prev.id)}>
        <ChevronLeftIcon />
      </IconButton>
      <IconButton label={t.drawer.next} disabled={!next} onClick={() => next && onNavigate(next.id)}>
        <ChevronRightIcon />
      </IconButton>
    </>
  );
  const askHref = askAbout(t.ask.aboutSection(section.title, doc.title));

  return (
    <Drawer
      open={sectionId !== null}
      onClose={onClose}
      title={section.title}
      meta={
        <span className="font-mono">
          {t.drawer.meta(sectionNumber(index), doc.sections.length, doc.title)}
        </span>
      }
      actions={stepper}
      footerClassName="md:hidden"
      footer={
        <Button className="w-full" onClick={() => onPractice(section.id)}>
          {resume ? continueLabel(t, resume.answered) : t.drawer.practice}
        </Button>
      }
    >
      <div key={section.id} className="px-5 py-5 md:px-6">
        <StateLine section={section} />
        <Original section={section} askHref={askHref} onLeave={onClose} />
        <PastQuestions section={section} />
      </div>
    </Drawer>
  );
}

function StateLine({ section }: { section: Section }) {
  const t = useT().learn;
  return (
    <p className="flex flex-wrap items-center gap-2 text-sm text-graphite">
      <StatePill state={section.state} />
      {stateReason(section, t.drawer.reason)}
    </p>
  );
}

function Keywords({ section }: { section: Section }) {
  const t = useT().learn;
  return (
    <p className="text-sm text-graphite">
      {section.keywords.join(" · ")} <span className="text-graphite/70">{t.drawer.minutes(section.minutes)}</span>
    </p>
  );
}

/** 原文: 默认只露开头一两句 (直接截原文, 不是模型写的), 点开在原地读整节 */
function Original({ section, askHref, onLeave }: { section: Section; askHref: string; onLeave: () => void }) {
  const t = useT().learn;
  const [whole, setWhole] = useState(false);
  return (
    <>
      <h3 className="mt-7 text-sm font-medium text-ink">{t.drawer.theSection}</h3>
      <div className="mt-2 space-y-3 border-l-2 border-line-strong pl-4 text-base leading-relaxed text-graphite">
        {(whole ? section.text : section.text.slice(0, 1)).map((p, i) => (
          <p key={i}>{p}</p>
        ))}
      </div>
      <div className="mt-3">
        <Keywords section={section} />
      </div>
      <p className="mt-3 flex gap-4 text-sm">
        <button type="button" onClick={() => setWhole(!whole)} aria-expanded={whole} className={mutedLinkClasses}>
          {whole ? t.drawer.showLess : t.drawer.readWhole}
        </button>
        {/* 去 Ask 时先关上抽屉: 抽屉在最上层, Learn 被隐藏了它也还盖在页面上 */}
        <KbTabLink href={askHref} onClick={onLeave} className={mutedLinkClasses}>
          {t.drawer.askAbout}
        </KbTabLink>
      </p>
    </>
  );
}

function PastQuestions({ section }: { section: Section }) {
  const t = useT().learn;
  const past = pastQuestions(section);
  return (
    <>
      <h3 className="mt-8 text-sm font-medium text-ink">
        {t.drawer.pastQuestions}
        {past.length > 0 && <span className="font-normal text-graphite"> · {past.length}</span>}
      </h3>
      {past.length === 0 ? (
        <p className="mt-2 text-sm text-graphite">{t.drawer.noPast}</p>
      ) : (
        <ul className="mt-2 divide-y divide-line">
          {past.map((q, i) => (
            <li key={i}>
              {/* 原生 details: 点开看当时的讲解和出处, 键盘和读屏都不用自己处理 */}
              <details className="group">
                <summary className="flex cursor-pointer list-none items-center gap-3 rounded-xl px-2 py-3 text-sm text-ink transition hover:bg-canvas focus-ring [&::-webkit-details-marker]:hidden">
                  <ResultMark right={q.right} />
                  <span className="min-w-0 flex-1">{q.prompt}</span>
                  <span className="hidden shrink-0 text-xs text-graphite sm:inline">
                    {q.date} · {t.modes[q.mode].label}
                  </span>
                  <ChevronRightIcon className="size-3.5 shrink-0 text-graphite transition-transform group-open:rotate-90" />
                </summary>
                <PastDetail prompt={q.prompt} />
              </details>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/** 点开一道答过的题: 当时的讲解 (带角标) + 原文出处 */
function PastDetail({ prompt }: { prompt: string }) {
  const q = [...questionsFor("quick"), ...questionsFor("explain")].find((x) => ("prompt" in x ? x.prompt : "") === prompt);
  if (!q) return null;
  return (
    <div className="space-y-3 px-2 pb-4 pl-11">
      <p className="text-sm leading-relaxed text-ink">
        <CitedText text={q.explanation} />
      </p>
      {q.sources.map((s, i) => (
        <SourceQuote key={s.name + i} index={i + 1} source={s} />
      ))}
    </div>
  );
}
