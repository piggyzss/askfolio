"use client";

/**
 * 一轮结束: "What you picked up". 不是成绩单 -
 * 列出这一轮弄清楚了什么 (绿色对勾), 哪里值得再看看 (黄色, 带原文), 主题的软状态怎么变了, 再给几个下一步.
 */

import { LearnArt } from "@/components/illustrations/scenes";
import { KbTabLink } from "@/components/layout/kb-nav";
import { useT } from "@/components/layout/locale-provider";
import { Button, buttonClasses } from "@/components/ui/button";
import { SourceChip } from "@/components/ui/source-chip";
import type { SectionState } from "../utils/model";
import { ResultMark, type Scope, StatePill } from "./parts";
import type { Result } from "./round";

export function Summary({
  scope,
  results,
  next,
  askAbout,
  onAgain,
  onDone,
}: {
  scope: Scope;
  results: Result[];
  /** 下一步练什么 (同一份文档里下一节还没熟的, 或者推荐里的); 没有就不显示 */
  next?: { label: string; start: () => void };
  askAbout: (text: string) => string;
  onAgain: () => void;
  /** 结束: 回到进来的地方 (首页或文档视图) */
  onDone: () => void;
}) {
  const t = useT().learn;
  const allRight = results.every((r) => r.right);
  // 软状态往前走一步: 全对了才升一级; 没全对也至少是 "还在学" (学过了)
  // 只练一节时才有 "软状态变化"; 练整份文档或混合时不显示
  const before = scope.state;
  // 全对: 原来就熟了 (Familiar) → 金星; 否则 → Familiar. 没全对 → Learning (学过了). 金星全对还是金星
  // (真实规则看最近两次是否都全对、而且不在同一天, 见 mock.ts 的 SectionState)
  const after: SectionState | undefined =
    before && (allRight ? (before === "familiar" || before === "star" ? "star" : "familiar") : "learning");
  const missed = results.filter((r) => !r.right);

  return (
    <div className="p-4 md:p-6">
      <header className="flex flex-col items-center gap-4 text-center sm:flex-row sm:text-left">
        <LearnArt mood="wow" className="w-36 shrink-0" />
        <div>
          <p className="font-mono text-xs text-brand">{t.summary.roundDone(scope.name)}</p>
          <h2 className="mt-1 text-2xl tracking-[-0.02em] text-ink">{t.summary.title}</h2>
          {before && after && after !== before && (
            <p className="mt-2 flex items-center justify-center gap-2 text-sm text-graphite sm:justify-start">
              <StatePill state={before} />→<StatePill state={after} />
            </p>
          )}
        </div>
      </header>

      <ul className="mt-5 space-y-2">
        {results.map(({ question, right }) => (
          <li key={question.id} className="flex gap-3 rounded-xl border border-line px-4 py-3">
            <ResultMark right={right} />
            <div className="min-w-0">
              <p className="text-base text-ink">
                {right ? "" : <span className="text-graphite">{t.summary.worthAnotherLook}</span>}
                {question.takeaway}
              </p>
              {!right && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {question.sources.map((s, i) => (
                    <SourceChip key={s.name + i} index={i + 1} name={s.name} />
                  ))}
                </div>
              )}
            </div>
          </li>
        ))}
      </ul>

      {/* 下一步: 接着学 (主按钮) / 下一节或混合 / 去问一问 (带着没弄清的那一点); 最右边 Done 回到进来的地方 */}
      <div className="mt-6 flex flex-wrap items-center gap-2">
        <Button size="sm" onClick={onAgain}>
          {t.summary.keepGoing}
        </Button>
        {next && (
          <Button variant="secondary" size="sm" onClick={next.start}>
            {next.label}
          </Button>
        )}
        {missed.length > 0 && (
          <KbTabLink href={askAbout(t.ask.explainMore(missed[0].question.takeaway))} className={buttonClasses("secondary", "sm")}>
            {t.summary.askMissed}
          </KbTabLink>
        )}
        <Button variant="ghost" size="sm" onClick={onDone} className="sm:ml-auto">
          {t.summary.done}
        </Button>
      </div>
    </div>
  );
}
