"use client";

/** 三种题型共用的零件: 题目块, 讲解 + 原文 + 底部按钮, 底部按钮那一行, 批改慢时的提示 */

import { useEffect, useState } from "react";

import { KbTabLink } from "@/components/layout/kb-nav";
import { useT } from "@/components/layout/locale-provider";
import { Button } from "@/components/ui/button";
import { FolioFaceArt } from "@/components/illustrations/scenes";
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

/**
 * 批改比平时慢: 交了以后过了 SLOW_MS 还没结果, 下面出一条淡紫小条 (Folio + 一句「再等几秒」).
 * 平时批改 2 秒左右 (docs/ideas/product/learning-report.md 量到的数字), 正常情况看不到它;
 * 最长等多久由后端的总时限管 (超时报「模型这会儿忙」). 和手机端 features/practice/parts.tsx 的 SlowHint 一样.
 * onTint: 放在淡紫底 (追问框) 里时用白底, 不然看不出来.
 */
const SLOW_MS = 5000;

export function SlowHint({ active, onTint = false }: { active: boolean; onTint?: boolean }) {
  const t = useT().learn.explain;
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    setSlow(false);
    if (!active) return;
    const timer = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(timer);
  }, [active]);
  if (!active || !slow) return null;
  return (
    <p
      role="status"
      className={`mt-4 flex animate-tab-in items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-ink ${onTint ? "bg-surface" : "bg-brand-wash"}`}
    >
      <FolioFaceArt mood="calm" className="size-8 shrink-0" />
      {t.slow}
    </p>
  );
}
