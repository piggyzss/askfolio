"use client";

/**
 * 一轮里的题型选择: 是 "选一个值", 不是 "换一页" - 不用标签页的样子 (用户会以为点了去别处).
 * 平时收成一行, 点 "Change" 在原地展开三张选项卡片. 见 round.tsx
 */

import { useId, useState } from "react";
import { optionCardClasses } from "@/components/ui/radio-cards";
import { ChevronRightIcon } from "@/components/ui/icons";
import { useT } from "@/components/layout/locale-provider";
import type { Mode } from "./model";
import { MODES } from "./parts";
const TYPES = Object.keys(MODES) as Mode[];

/**
 * 题型: 是 "选一个值", 不是 "换一页" - 不用标签页的样子 (用户会以为点了去别处).
 * 平时收成一行: 现在是哪种 (图标 + 名字 + auto) + 为什么 + "Change". 点开在原地展开三张选项卡片 (图标 + 名字 + 一句说明),
 * 选一个就收起. 换题型是偶尔才做的事: 平时不占地方, 要换时说明最清楚. 换了以后这一轮剩下的题都用它
 */
export function TypePicker({ mode, auto, onChange, note }: { mode: Mode; auto: Mode | null; onChange: (m: Mode) => void; note: string }) {
  const [open, setOpen] = useState(false);
  const optionsId = useId();
  const t = useT().learn;
  const label = t.modes[mode].label;
  const { Icon } = MODES[mode];
  const autoTag = (m: Mode, on: boolean) =>
    m === auto && (
      <span className={`rounded-full px-1.5 font-mono text-[10px] leading-4 ${on ? "bg-brand/12 text-brand" : "bg-ink/5 text-graphite"}`}>{t.typePicker.auto}</span>
    );
  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={optionsId}
        onClick={() => setOpen(!open)}
        className="flex w-full items-center gap-2.5 rounded-2xl border border-line px-3 py-2 text-left text-sm transition hover:border-line-strong focus-ring"
      >
        <Icon className="size-3.5 text-brand" />
        <span className="font-medium text-ink">{label}</span>
        {autoTag(mode, true)}
        <span className="min-w-0 flex-1 truncate text-graphite">{note}</span>
        <span className="shrink-0 text-graphite">{open ? t.typePicker.done : t.typePicker.change}</span>
        <ChevronRightIcon className={`size-3.5 shrink-0 text-graphite transition-transform ${open ? "-rotate-90" : "rotate-90"}`} />
      </button>
      {/* 展开 / 收起: grid 的 0fr → 1fr 过渡高度; 收起时 inert, 键盘 Tab 不会走进看不见的选项 */}
      <div className={`grid transition-[grid-template-rows] duration-300 ease-out ${open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
        <div id={optionsId} inert={!open} className="overflow-hidden">
          <div role="radiogroup" aria-label={t.typePicker.label} className="grid gap-2 pt-2 sm:grid-cols-3">
            {TYPES.map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={m === mode}
                onClick={() => {
                  onChange(m);
                  setOpen(false);
                }}
                className={`flex items-start gap-2.5 px-3 py-2.5 text-left ${optionCardClasses(m === mode)}`}
              >
                <TypeIcon mode={m} className={`mt-0.5 size-3.5 shrink-0 ${m === mode ? "text-brand" : "text-graphite"}`} />
                <span className="min-w-0">
                  <span className="flex items-center gap-1.5 text-sm font-medium text-ink">
                    {t.modes[m].label}
                    {autoTag(m, m === mode)}
                  </span>
                  <span className="block text-xs text-graphite">{t.modes[m].hint}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function TypeIcon({ mode, className }: { mode: Mode; className: string }) {
  const { Icon } = MODES[mode];
  return <Icon className={className} />;
}
