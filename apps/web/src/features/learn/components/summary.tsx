"use client";

/**
 * 一轮结束: "What you picked up". 不是成绩单 -
 * 列出这一轮弄清楚了什么 (绿色对勾), 哪里值得再看看 (黄色, 带原文), 主题的软状态怎么变了, 再给几个下一步.
 */

import Link from "next/link";
import { LearnArt } from "@/components/illustrations/scenes";
import { KbTabLink } from "@/components/layout/kb-nav";
import { useT } from "@/components/layout/locale-provider";
import { Button, buttonClasses } from "@/components/ui/button";
import { SourceChip } from "@/components/markdown/source-chip";
import type { LearnRound } from "@/lib/api/client";
import { routes } from "@/lib/routes";
import { ResultMark, StatePill } from "./parts";
import type { Scope } from "../utils/scope";

export function Summary({
  scope,
  round,
  next,
  askAbout,
  onAgain,
  onDone,
}: {
  scope: Scope;
  /** 做完的这一轮 (后端的收获在 round.summary 里: 弄清楚的, 值得再看的) */
  round: LearnRound;
  /** 下一步练什么 (同一份文档里下一节还没熟的, 或者推荐里的); 没有就不显示 */
  next?: { label: string; start: () => void };
  askAbout: (text: string) => string;
  onAgain: () => void;
  /** 结束: 回到进来的地方 (首页或文档视图) */
  onDone: () => void;
}) {
  const t = useT().learn;
  const summary = round.summary ?? { right: 0, total: 0, understood: [], review: [] };
  // 只练一节时才有 "软状态变化": 之后是哪一档由后端按这一轮的正确率算好 (section_state); 练整份文档或混合时没有
  const before = scope.state;
  const after = round.summary?.section_state ?? undefined;
  const missed = summary.review;

  return (
    <div className="p-4 md:p-6">
      <header className="flex flex-col items-center gap-4 text-center sm:flex-row sm:text-left">
        <LearnArt mood="wow" className="w-36 shrink-0" />
        <div>
          <p className="font-mono text-xs text-brand">{t.summary.roundDone(scope.name)}</p>
          <h2 className="mt-1 text-2xl tracking-[-0.02em] text-ink">{t.summary.title}</h2>
          {round.mode === "adaptive" && <GoalsResult round={round} />}
          {before && after && after !== before && (
            <p className="mt-2 flex items-center justify-center gap-2 text-sm text-graphite sm:justify-start">
              <StatePill state={before} />→<StatePill state={after} />
            </p>
          )}
        </div>
      </header>

      {/* 先列弄清楚的 (收获一句话), 再列值得再看的 (带原文出处) */}
      <ul className="mt-5 space-y-2">
        {summary.understood.map((takeaway, i) => (
          <li key={`ok-${i}`} className="flex gap-3 rounded-xl border border-line px-4 py-3">
            <ResultMark right />
            <p className="min-w-0 text-base text-ink">{takeaway}</p>
          </li>
        ))}
        {summary.review.map((item) => (
          <li key={item.question.id} className="flex gap-3 rounded-xl border border-line px-4 py-3">
            <ResultMark right={false} />
            <div className="min-w-0">
              <p className="text-base text-ink">
                <span className="text-graphite">{t.summary.worthAnotherLook}</span>
                {item.takeaway}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {item.sources.map((s, i) => (
                  <SourceChip key={s.name + i} index={i + 1} name={s.name} />
                ))}
              </div>
            </div>
          </li>
        ))}
      </ul>

      {/* 下一步: 接着学 (主按钮) / 下一节或混合 / 去问一问 (带着没弄清的那一点); 最右边 Done 回到进来的地方 */}
      <div className="mt-6 flex flex-wrap items-center gap-2">
        {/* 从报告开的一轮: 练完已经生成了新报告, 下一步是去看它 (再开一轮要从新报告开) */}
        {round.mode === "adaptive" ? (
          <Link href={routes.knowledgeBaseReport(round.kb_id)} className={buttonClasses("primary", "sm")}>
            {t.summary.seeReport}
          </Link>
        ) : (
          <Button size="sm" onClick={onAgain}>
            {t.summary.keepGoing}
          </Button>
        )}
        {next && (
          <Button variant="secondary" size="sm" onClick={next.start}>
            {next.label}
          </Button>
        )}
        {missed.length > 0 && (
          <KbTabLink href={askAbout(t.ask.explainMore(missed[0].takeaway))} className={buttonClasses("secondary", "sm")}>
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

/** 自适应的一轮: 目标练熟了几个, 哪些下次再看 (新报告的入口是下面的主按钮) */
function GoalsResult({ round }: { round: LearnRound }) {
  const t = useT().learn.summary;
  const known = round.goals.filter((g) => g.status === "known").length;
  const later = round.goals.filter((g) => g.status !== "known").map((g) => g.title);
  return (
    <p className="mt-2 text-sm text-graphite">
      <span className="text-ink">{t.goals(known, round.goals.length)}</span>
      {later.length > 0 && t.goalsLater(later.join(" · "))}
    </p>
  );
}
