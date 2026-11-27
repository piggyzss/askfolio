"use client";

/**
 * 一轮里题目上方的一行: 这一轮用的是哪种题型 (图标 + 名字 + auto 标记) + 为什么.
 * 只是说明, 不能点: 一轮的题在开始时一次出好 (LangGraph 一次出一批, 见 docs/ideas/agent/learn-graph.md),
 * 题型在出题前就定了, 做的过程中不能换. 想固定某一种, 在 Learn 首页的题型设置里改, 下一轮生效
 */

import { useT } from "@/components/layout/locale-provider";
import type { Mode } from "@askfolio/core/learn";
import { MODES } from "../parts";

export function TypeRow({ mode, auto, note }: { mode: Mode; auto: boolean; note: string }) {
  const t = useT().learn;
  const { Icon } = MODES[mode];
  return (
    <p data-testid="question-type" className="flex items-center gap-2.5 rounded-2xl border border-line px-3 py-2 text-sm">
      <Icon className="size-3.5 shrink-0 text-brand" />
      <span className="font-medium text-ink">{t.modes[mode].label}</span>
      {auto && <span className="rounded-full bg-brand/12 px-1.5 font-mono text-[10px] leading-4 text-brand">{t.typePicker.auto}</span>}
      <span className="min-w-0 flex-1 truncate text-graphite">{note}</span>
    </p>
  );
}
