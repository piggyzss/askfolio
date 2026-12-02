"use client";

/**
 * 章节抽屉: 回答 "这一节我掌握得怎样?" (文档页点一节, 从右边滑出; 目录留在后面, 关上回到原处).
 * 桌面上抽屉只用来看, 不开练: 练是 "换个地方做事", 在目录那一行悬停时出现的 Practice (doc-view.tsx).
 * 否则点了要先关抽屉再换页面, 两次跳转. 手机上抽屉铺满全屏 (像换了一页), 没有悬停: 底部一条 Practice / Continue.
 *
 *   头部      章节名; "Section 03 of 12 · 文档名"; ×
 *   状态      状态胶囊 + 一句依据 (2 of 3 right last time · Nov 14)
 *   答过的题   每题对 / 错, 哪天, 什么题型; 点开看当时的讲解和出处 (出处能点: 文档抽屉盖在上面, 高亮那一句)
 * 不放原文: 要读原文从出处点进文档
 */

import { StarCostMark } from "../star-cost";
import { useLocale, useT } from "@/components/layout/locale-provider";
import { useEffect, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { Collapsible } from "@/components/ui/collapsible";
import { Skeleton } from "@/components/ui/skeleton";
import type { LearnSectionDetail } from "@/lib/api/client";
import { errorMessage } from "@askfolio/core/api";
import { formatMonthDay } from "@askfolio/core/format";
import { loadSectionAction } from "../../actions";
import { type LearnDocument, modeOfKind, type Section, stateReason, type Unfinished, unfinishedAt } from "@askfolio/core/learn";
import { CitedText, ResultMark, SourceQuote, StatePill } from "../parts";
import { againLabel, continueLabel, sectionNumber } from "../../utils/text";

export function SectionDrawer({
  kbId,
  doc,
  sectionId,
  unfinished,
  onClose,
  onPractice,
}: {
  kbId: string;
  doc: LearnDocument;
  /** 打开的是哪一节; null = 抽屉关着 */
  sectionId: string | null;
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
  const resume = unfinishedAt(unfinished, doc.id, section.id);
  // 答过的题: 打开哪一节才去取哪一节 (总览里只有标题和状态)
  const detail = useSectionDetail(kbId, sectionId);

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
      footerClassName="md:hidden"
      footer={
        <Button className="w-full" onClick={() => onPractice(section.id)}>
          {resume ? continueLabel(t, resume) : againLabel(t, section.state, t.drawer.practice)}
          {!resume && <StarCostMark />}
        </Button>
      }
    >
      <div key={section.id} className="px-5 py-5 md:px-6">
        {detail.error ? (
          <Alert>{detail.error}</Alert>
        ) : !detail.data || detail.data.id !== section.id ? (
          <div className="space-y-3" aria-busy="true">
            <Skeleton className="h-5 w-48" />
            <Skeleton className="h-24 w-full" />
          </div>
        ) : (
          <>
            <StateLine section={section} detail={detail.data} />
            <PastQuestions detail={detail.data} />
          </>
        )}
      </div>
    </Drawer>
  );
}

/** 打开的那一节答过的题. 换一节就重新取; 抽屉关着 (sectionId 是 null) 不取 */
function useSectionDetail(kbId: string, sectionId: string | null) {
  const t = useT();
  const [state, setState] = useState<{ data?: LearnSectionDetail; error?: string }>({});
  useEffect(() => {
    if (!sectionId) return;
    let live = true;
    loadSectionAction(kbId, sectionId).then((result) => {
      if (!live) return;
      setState(result.ok ? { data: result.data } : { error: errorMessage(result.error, t) });
    });
    return () => {
      live = false;
    };
  }, [kbId, sectionId, t]);
  return state;
}

function StateLine({ section, detail }: { section: Section; detail: LearnSectionDetail }) {
  const t = useT().learn;
  const locale = useLocale();
  return (
    <p className="flex flex-wrap items-center gap-2 text-sm text-graphite">
      <StatePill state={section.state} />
      {stateReason(section.state, detail.past, t.drawer.reason, (iso) => formatMonthDay(iso, locale))}
    </p>
  );
}

function PastQuestions({ detail }: { detail: LearnSectionDetail }) {
  const t = useT().learn;
  const locale = useLocale();
  const past = detail.past;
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
              {/* 点开看当时的讲解和出处 */}
              <Collapsible
                summary={
                  <>
                    <ResultMark right={q.right} />
                    <span className="min-w-0 flex-1">{q.prompt}</span>
                    <span className="hidden shrink-0 text-xs text-graphite sm:inline">
                      {formatMonthDay(q.answered_at, locale)} · {t.modes[modeOfKind[q.kind]].label}
                    </span>
                  </>
                }
              >
                <div className="space-y-3 px-2 pb-4">
                  <p className="text-sm leading-relaxed text-ink">
                    <CitedText text={q.explanation} />
                  </p>
                  {q.sources.map((s, j) => (
                    <SourceQuote key={s.name + j} index={j + 1} source={s} />
                  ))}
                </div>
              </Collapsible>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
