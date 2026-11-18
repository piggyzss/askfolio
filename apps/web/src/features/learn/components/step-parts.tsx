"use client";

/** 三种题型共用的零件: 题目块, 讲解 + 原文 + 底部按钮, 底部按钮那一行 */

import { KbTabLink } from "@/components/layout/kb-nav";
import { useT } from "@/components/layout/locale-provider";
import { Button } from "@/components/ui/button";
import { ArrowRightIcon } from "@/components/ui/icons";
import type { LearnFeedback } from "@/lib/api/client";
import { CitedText, ResultMark, SourceQuote } from "./parts";

/** 题目: 淡紫底的一块, 上面一行小字 "Question 2", 混合 / 整份文档时后面跟着出处 (文档 · 章节) */
export function Prompt({ number, from, children }: { number: number; from?: string; children: React.ReactNode }) {
  const t = useT().learn.round;
  return (
    <div className="rounded-2xl bg-brand-wash px-5 py-4">
      <p className="flex min-w-0 items-baseline gap-2 text-xs">
        <span className="shrink-0 font-mono text-brand">{t.question(number)}</span>
        {from && <span className="truncate text-graphite">{from}</span>}
      </p>
      <p className="mt-1.5 text-lg leading-snug text-ink">{children}</p>
    </div>
  );
}

/** 讲解 + 原文 + 底部按钮 (左边 "去问一问", 右边下一题). 讲解和出处来自后端的批改 (交了答案才有) */
export function Explanation({
  icon,
  lead,
  feedback,
  last,
  askAbout,
  onNext,
}: {
  icon: "right" | "again";
  lead: string;
  feedback: Pick<LearnFeedback, "explanation" | "sources" | "takeaway">;
  last: boolean;
  askAbout: (text: string) => string;
  onNext: () => void;
}) {
  const t = useT().learn;
  return (
    <div className="mt-4 animate-tab-in">
      <div className="flex gap-3">
        <ResultMark right={icon === "right"} />
        <p className="text-base leading-relaxed text-ink">
          {lead} <CitedText text={feedback.explanation} />
        </p>
      </div>
      <div className="mt-3 space-y-2">
        {feedback.sources.map((s, i) => (
          <SourceQuote key={s.name + i} index={i + 1} source={s} />
        ))}
      </div>
      <Footer>
        {/* Learn → Ask: 带着这一题的要点跳过去, 填进提问框 */}
        <KbTabLink href={askAbout(t.ask.explainMore(feedback.takeaway))} className="inline-flex items-center gap-1 rounded-full px-2 text-sm text-graphite transition hover:text-ink focus-ring">
          {t.round.askAbout}
          <ArrowRightIcon className="size-3.5" />
        </KbTabLink>
        <Button size="sm" onClick={onNext} data-autofocus>
          {last ? t.round.seeSummary : t.round.nextQuestion}
        </Button>
      </Footer>
    </div>
  );
}

export function Footer({ children }: { children: React.ReactNode }) {
  return <div className="mt-5 flex items-center justify-between gap-3">{children}</div>;
}
