"use client";

/**
 * 一份学习报告 (数字都是后端程序算的, 只有点评是模型写的):
 *   几个大数字 (已掌握 / 练过 / 答对 / 学习天数 / 提过的问题) + 和上一份比
 *   点评 (淡紫底, 两三句)
 *   每一节在哪一档 (五档各几节)
 *   值得再看看: 待巩固的节, 带最近答错的那道题和原文
 *   已掌握 · 下一步 (去练) · 你问过
 */

import Link from "next/link";
import { useLocale, useT } from "@/components/layout/locale-provider";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ArrowRightIcon, SparkleIcon } from "@/components/ui/icons";
import type { LearnReport } from "@/lib/api/client";
import { routes } from "@/lib/routes";
import { formatDate } from "@askfolio/core/format";
import { SourceQuote, StatePill } from "../parts";

const STATES = ["star", "familiar", "learning", "review", "new"] as const;

export function ReportView({ report }: { report: LearnReport }) {
  const t = useT().learn.report;
  const locale = useLocale();
  const percent = report.answers ? Math.round((report.right / report.answers) * 100) : 0;
  const prev = report.previous;
  const figures = [
    { label: t.stats.known, value: report.known, sub: t.ofTotal(report.known, report.sections_total) },
    { label: t.stats.practiced, value: report.practiced, sub: t.ofTotal(report.practiced, report.sections_total) },
    { label: t.stats.correct, value: `${percent}%`, sub: `${report.right} / ${report.answers}` },
    { label: t.stats.days, value: report.active_days },
    { label: t.stats.asked, value: report.asked },
  ];

  return (
    <div className="space-y-6">
      <p className="font-mono text-xs text-graphite">{t.generatedAt(formatDate(report.created_at, locale))}</p>

      <Card>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-5">
          {figures.map((f) => (
            <div key={f.label}>
              <dt className="text-sm text-graphite">{f.label}</dt>
              <dd className="mt-1 text-[1.75rem] leading-none font-light tracking-[-0.02em] text-ink tabular-nums">{f.value}</dd>
              {f.sub && <dd className="mt-1.5 font-mono text-xs text-graphite">{f.sub}</dd>}
            </div>
          ))}
        </dl>
        {prev && (
          <p className="mt-5 border-t border-line pt-4 text-sm text-graphite">
            {t.sinceLast(report.practiced - prev.practiced, report.known - prev.known)}
          </p>
        )}
      </Card>

      {report.commentary && (
        <div className="flex gap-3 rounded-2xl bg-brand-wash px-5 py-4">
          <SparkleIcon className="mt-1 size-4 shrink-0 text-brand" />
          <p className="text-base leading-relaxed text-ink">{report.commentary}</p>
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
        <Section
          title={t.next}
          // 自适应的一轮: 目标就是下面这几节 (后端从这份报告的 next 里取)
          action={
            <Link href={routes.knowledgeBaseTab(report.kb_id, "learn", { report: report.id })} className={buttonClasses("primary", "sm")}>
              <SparkleIcon />
              {t.practiceRound}
            </Link>
          }
        >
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

function Section({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-xl font-medium tracking-[-0.01em] text-ink">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}
