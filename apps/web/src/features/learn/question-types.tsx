"use client";

/**
 * 题型设置: Learn 首页 "Your documents" 右边的齿轮 → 一个正式的弹窗 (和知识库设置同一种: 顶上图标块 + 标题).
 * 四个选项是卡片 (图标 + 一句说明): 自动 (推荐, 按掌握程度安排) / 总是某一种. 选了立刻生效, 弹窗关上.
 * 开始之前不用选题型, 这里只给 "总想用某一种" 的人; 一轮里仍然可以换
 */

import { useState } from "react";
import { Dialog } from "@/components/ui/dialog";
import { optionCardClasses } from "@/components/ui/radio-cards";
import { IconButton } from "@/components/ui/icon-button";
import { SettingsIcon, SparkleIcon } from "@/components/ui/icons";
import type { TypePreference } from "./model";
import { MODES } from "./parts";

const OPTIONS: { value: TypePreference; label: string; text: string; tile: string; Icon: (p: { className?: string }) => React.ReactNode }[] = [
  {
    value: "auto",
    label: "Automatic",
    text: "Picks by how well you know each section. New → Quick check, learning → Explain it, known → Flashcards.",
    tile: "bg-brand/10 text-brand",
    Icon: SparkleIcon,
  },
  { value: "quick", label: `Always ${MODES.quick.label}`, text: "Multiple choice. Fast, nothing to type.", tile: "bg-art-lilac/30 text-ink", Icon: MODES.quick.Icon },
  { value: "explain", label: `Always ${MODES.explain.label}`, text: "In your own words, with one follow-up.", tile: "bg-art-butter/40 text-ink", Icon: MODES.explain.Icon },
  { value: "cards", label: `Always ${MODES.cards.label}`, text: "Flip a card and say how well you knew it.", tile: "bg-art-sky/35 text-ink", Icon: MODES.cards.Icon },
];

export function QuestionTypes({ value, onChange }: { value: TypePreference; onChange: (p: TypePreference) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <IconButton label="Question types" onClick={() => setOpen(true)} className="-mr-1.5">
        <SettingsIcon />
      </IconButton>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Question types"
        description="How questions are picked when you practice."
        icon={<SettingsIcon />}
      >
        <div role="radiogroup" aria-label="Question types" className="space-y-2">
          {OPTIONS.map(({ value: v, label, text, tile, Icon }) => {
            const on = v === value;
            return (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => {
                  onChange(v);
                  setOpen(false);
                }}
                className={`flex w-full items-start gap-3 p-3.5 text-left ${optionCardClasses(on)}`}
              >
                <span className={`grid size-8 shrink-0 place-items-center rounded-lg ${tile}`}>
                  <Icon className="size-4" />
                </span>
                <span>
                  <span className={`text-sm font-medium ${on ? "text-brand" : "text-ink"}`}>
                    {label}
                    {v === "auto" && <span className="font-normal text-graphite"> · recommended</span>}
                  </span>
                  <span className="mt-0.5 block text-xs leading-relaxed text-graphite">{text}</span>
                </span>
              </button>
            );
          })}
        </div>
        <p className="mt-4 text-center text-xs text-graphite">You can always switch inside a round.</p>
      </Dialog>
    </>
  );
}
