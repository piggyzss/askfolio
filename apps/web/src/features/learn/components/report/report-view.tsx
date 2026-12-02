"use client";

/**
 * 一份学习报告 (数字都是后端程序算的, 只有点评是模型写的), 在页面的紫色海报下面 (和手机端一样):
 *   三个数字 (已掌握 / 答对 / 学习天数, 白卡)
 *   奶油黄大方块「按这份报告练一轮」(自适应的一轮, 目标是 report.next 里的几节) + 和上一份比
 *   点评: Folio 说 (和提问页的回答气泡一样)
 *   每一节在哪一档 (五档各几节)
 *   值得再看看: 待巩固的节, 带最近答错的那道题和原文
 *   已掌握 · 也可以一节一节练 (去练) · 你问过
 */

import Link from "next/link";
import { useT } from "@/components/layout/locale-provider";
import { FolioMark, LearnArt } from "@/components/illustrations/scenes";
import { buttonClasses } from "@/components/ui/button";
import { Card, panelClasses } from "@/components/ui/card";
import { ArrowRightIcon } from "@/components/ui/icons";
import type { LearnReport } from "@/lib/api/client";
import { routes } from "@/lib/routes";
import { SourceQuote, StatePill } from "../parts";
import { StarCostMark, StarCostProvider } from "../star-cost";

const STATES = ["star", "familiar", "learning", "review", "new"] as const;

export function ReportView({ report, starCost }: { report: LearnReport; starCost: number | null }) {
  const t = useT().learn.report;
  const percent = report.answers ? Math.round((report.right / report.answers) * 100) : 0;
  const prev = report.previous;

  return (
    <div className="space-y-6">
      <div>
        <dl className="grid grid-cols-3 gap-3">
          <Stat label={t.stats.known} value={String(report.known)} unit={` / ${report.sections_total}`} />
          <Stat label={t.stats.correct} value={`${percent}%`} />
          <Stat label={t.stats.days} value={String(report.active_days)} />
        </dl>

        {/* 下一步: 奶油黄大方块 (自适应的一轮: 目标就是 report.next 里这几节, 后端从这份报告里取) */}
        {report.next.length > 0 && (
          <Link
            href={routes.knowledgeBaseTab(report.kb_id, "learn", { report: report.id })}
            className="group relative mt-3 block h-44 overflow-hidden rounded-3xl bg-cream p-5 focus-ring md:p-6"
          >
            <p className="text-xs text-ink/60">{t.nextEyebrow(report.next.length)}</p>
            <p className="mt-1.5 max-w-[55%] text-lg font-medium sm:text-xl tracking-[-0.01em] text-ink md:text-2xl">{t.practiceRound}</p>
            <span className="absolute bottom-5 left-5 flex items-center gap-2 md:left-6">
              <span className="grid size-10 place-items-center rounded-full bg-primary text-on-fill transition-transform group-hover:translate-x-0.5">
                <ArrowRightIcon className="size-4" />
              </span>
              {starCost !== null && (
                <span className="inline-flex h-6 items-center rounded-full bg-surface pr-2 pl-0.5 text-ink">
                  <StarCostProvider value={starCost}>
                    <StarCostMark />
                  </StarCostProvider>
                </span>
              )}
            </span>
            <LearnArt className="pointer-events-none absolute top-6 -right-3 w-40 sm:top-3 sm:right-6 md:w-52" />
          </Link>
        )}
        {prev && <p className="mt-3 text-sm text-graphite">{t.sinceLast(report.practiced - prev.practiced, report.known - prev.known)}</p>}
      </div>

      {/* 点评: Folio 说 (和提问页的回答气泡一样) */}
      {report.commentary && (
        <div className="flex gap-3">
          <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full bg-art-lilac/25">
            <FolioMark className="w-3.5" />
          </span>
          <p className="w-fit max-w-full rounded-2xl rounded-tl-md border border-line bg-surface px-4 py-3 text-base leading-relaxed text-ink md:px-5">{report.commentary}</p>
        </div>
      )}

      {/* 有节、但一道题都还没做: 指一下下面的「下一步」(还没有任何一节时不说, 下面也没东西可指) */}
      {report.answers === 0 && report.sections_total > 0 && <p className="text-base text-graphite">{t.nothingYet}</p>}

      <Section title={t.mastery}>
        <div className="flex flex-wrap gap-2">
          {STATES.map((s) => (
            <span key={s} className="inline-flex items-center gap-2">
              <StatePill state={s} />
              <span className="font-mono text-sm text-ink">{report.counts[s]}</span>
            </span>
          ))}
        </div>
      </Section>

      {report.weak.length > 0 && (
        <Section title={t.weak}>
          <ul className="space-y-4">
            {report.weak.map((w) => (
              <li key={w.section_id}>
                <Card className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-base font-medium text-ink">{w.title}</p>
                      <p className="mt-0.5 truncate text-sm text-graphite">{w.doc_title}</p>
                    </div>
                    <StatePill state={w.state} />
                  </div>
                  {w.missed && (
                    <p className="text-sm text-graphite">
                      {t.lastMissed}
                      <span className="text-ink">{w.missed}</span>
                    </p>
                  )}
                  {w.source && <SourceQuote index={1} source={w.source} />}
                </Card>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {report.strong.length > 0 && (
        <Section title={t.strong}>
          <div className="flex flex-wrap gap-2">
            {report.strong.map((s) => (
              <span key={s.section_id} className="rounded-full border border-line bg-surface px-3 py-1 text-sm text-ink">
                {s.title}
              </span>
            ))}
          </div>
        </Section>
      )}

      {report.next.length > 0 && (
        <Section title={t.nextOneByOne}>
          <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
            {report.next.map((n) => (
              <li key={n.section_id} className="flex items-center gap-3 px-5 py-3.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-base text-ink">{n.title}</p>
                  <p className="truncate text-sm text-graphite">{n.doc_title}</p>
                </div>
                <StatePill state={n.state} />
                <Link href={routes.knowledgeBaseTab(report.kb_id, "learn")} className={buttonClasses("secondary", "sm")}>
                  {t.practice}
                  <ArrowRightIcon />
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {report.recent_questions.length > 0 && (
        <Section title={t.asked}>
          <ul className="space-y-2">
            {report.recent_questions.map((q, i) => (
              <li key={i}>
                <Link href={routes.knowledgeBaseTab(report.kb_id, "ask", { ask: q })} className="text-base text-graphite transition hover:text-ink">
                  “{q}”
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}

/** 最上面的三个数字之一: 白卡, 等宽大数字 + 一行小字 */
function Stat({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    // dt 在前 (读屏先读名字), 看起来数字在上: flex-col-reverse
    <div className={`${panelClasses} flex flex-col-reverse px-4 py-3.5`}>
      <dt className="mt-2 truncate text-xs text-graphite">{label}</dt>
      <dd className="font-mono text-2xl leading-none text-ink tabular-nums">
        {value}
        {unit && <span className="text-sm text-graphite">{unit}</span>}
      </dd>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-xl font-medium tracking-[-0.01em] text-ink">{title}</h2>
      </div>
      {children}
    </section>
  );
}
