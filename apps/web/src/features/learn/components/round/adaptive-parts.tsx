"use client";

/**
 * 自适应的一轮 (从学习报告开, 每一步由模型决定, 见 docs/ideas/agent/adaptive-tutor.md) 用到的几块:
 *   GoalsStrip     头部下面一排目标小卡: 状态 + 这一轮在它上面的对错 (代替题号进度)
 *   TutorNote      Folio 说一句: 模型为什么出这道题 / 先讲一讲 (代替题型那一行)
 *   LessonStep     讲解卡: 同一个目标连错两次时, 先用原文讲一讲, 点「懂了，继续」
 *   PreparingNext  下一步还在后台准备 (模型在想下一题): 等一会儿
 */

import { useState } from "react";

import { FolioFaceArt } from "@/components/illustrations/scenes";
import { useT } from "@/components/layout/locale-provider";
import { Button } from "@/components/ui/button";
import { CheckIcon, RetryIcon } from "@/components/ui/icons";
import { TypingDots } from "@/components/ui/typing-dots";
import type { LearnGoal, LearnLesson } from "@/lib/api/client";
import { CitedText, SourceQuote } from "../parts";
import type { RoundStage } from "@askfolio/core/sse";

export function GoalsStrip({ goals, current }: { goals: LearnGoal[]; current?: string }) {
  const t = useT().learn.adaptive;
  return (
    <ul aria-label={t.goals} className="mt-4 grid gap-2 sm:grid-cols-3 sm:gap-3">
      {goals.map((g) => {
        const active = g.section_id === current && g.status === "practicing";
        return (
          <li
            key={g.section_id}
            data-testid="goal"
            data-status={g.status}
            className={`rounded-xl border px-3 py-2.5 ${active ? "border-brand/40 bg-brand-wash" : "border-line"}`}
          >
            <p className="flex items-center gap-1.5 text-sm text-ink">
              <GoalMark status={g.status} />
              <span className="min-w-0 truncate">{g.title}</span>
              <span className="sr-only">{t.status[g.status]}</span>
            </p>
            <p className="mt-1.5 flex h-4 items-center gap-1">
              {g.attempts.length === 0 && <span className="text-xs text-graphite">{t.notStarted}</span>}
              {g.attempts.map((right, i) => (
                <span key={i} className={`h-1 w-4 rounded-full ${right ? "bg-ink" : "bg-art-peach"}`} />
              ))}
            </p>
          </li>
        );
      })}
    </ul>
  );
}

function GoalMark({ status }: { status: LearnGoal["status"] }) {
  if (status === "known")
    return (
      <span className="grid size-4 shrink-0 place-items-center rounded-full bg-art-mint/50 text-ok">
        <CheckIcon className="size-2.5" />
      </span>
    );
  if (status === "later")
    return (
      <span className="grid size-4 shrink-0 place-items-center rounded-full bg-cream text-warn">
        <RetryIcon className="size-2.5" />
      </span>
    );
  return <span className="size-4 shrink-0 rounded-full border-[1.5px] border-line-strong" />;
}

/** Folio 说一句: 模型给的决策说明. 兜底出的题没有说明, 这时不显示 */
export function TutorNote({ note }: { note: string | null | undefined }) {
  if (!note) return null;
  return (
    <div data-testid="tutor-note" className="mb-5 flex items-end gap-2.5">
      <FolioFaceArt mood="happy" className="w-8 shrink-0" />
      <p className="rounded-2xl rounded-bl-md bg-bubble px-4 py-2.5 text-sm text-ink">{note}</p>
    </div>
  );
}

export function LessonStep({ lesson, goal, onAck }: { lesson: LearnLesson; goal: string; onAck: () => Promise<void> }) {
  const t = useT().learn.adaptive;
  const [busy, setBusy] = useState(false);
  return (
    <div data-testid="lesson">
      <div className="rounded-2xl bg-brand-wash px-5 py-4">
        <p className="font-mono text-xs text-brand">{t.lesson(goal)}</p>
        <p className="mt-2 text-base leading-relaxed text-ink">
          <CitedText text={lesson.text} />
        </p>
      </div>
      <div className="mt-3 space-y-2">
        {lesson.sources.map((s, i) => (
          <SourceQuote key={s.name + i} index={i + 1} source={s} />
        ))}
      </div>
      <div className="mt-5 flex justify-end">
        <Button
          size="sm"
          disabled={busy}
          data-autofocus
          onClick={async () => {
            setBusy(true);
            await onAck();
            setBusy(false);
          }}
        >
          {t.gotIt}
        </Button>
      </div>
    </div>
  );
}

/** 后台在准备下一步: stage 是推送过来的进度 (还没收到时是 null, 显示默认的那句) */
export function PreparingNext({ stage = null }: { stage?: RoundStage | null }) {
  const t = useT().learn.adaptive;
  return (
    <div data-testid="preparing-next" role="status" className="flex items-center gap-3 rounded-2xl bg-brand-wash px-5 py-4 text-sm text-graphite">
      <FolioFaceArt mood="happy" className="w-7 shrink-0" />
      <span>{stage ? t.stages[stage] : t.preparing}</span>
      <span className="inline-flex items-end gap-0.5 pb-0.5">
        <TypingDots className="size-1 bg-brand" />
      </span>
    </div>
  );
}
