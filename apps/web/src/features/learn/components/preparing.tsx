"use client";

import { useEffect, useState } from "react";
import { PreparingArt } from "@/components/illustrations/scenes";
import { useT } from "@/components/layout/locale-provider";
import { CheckIcon } from "@/components/ui/icons";
import { TypingDots } from "@/components/ui/typing-dots";
import type { TypePreference } from "@askfolio/core/learn";
import type { Scope } from "../utils/scope";

/**
 * 开一轮时插画演哪一场, 跟着题型设置: 闪卡 → 发牌, 快速检查 → 想题 (? → A → 对勾), 用自己的话讲 → 写题.
 * "自动" 时这一轮是什么题型要等后端出完题才知道, 统一用发牌
 */
const PREPARING_SCENE = { auto: "dealing", cards: "dealing", quick: "thinking", explain: "writing" } as const satisfies Record<
  TypePreference,
  "writing" | "dealing" | "thinking"
>;

/**
 * 开一轮时: 后端在出题 (调模型, 要 5–6 秒). 一张动画插画 + 横排的三步 (读这一节 → 出题 → 对照原文检查).
 * 出题本身没有进度可报, 三步按经验时间亮起 (每 2 秒一步), 最后一步停在那等结果.
 */
export function Preparing({ scope, preference }: { scope: Scope; preference: TypePreference }) {
  const t = useT().learn;
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, []);
  // 从报告开的一轮: 开局只出第一题 (之后每一题由模型按作答现想), 说法不一样
  const copy = scope.level === "report" ? t.preparing.report : null;
  const steps = copy ? [copy.steps.read, copy.steps.goals, copy.steps.write] : [t.preparing.steps.read, t.preparing.steps.write, t.preparing.steps.check];
  const current = Math.min(steps.length - 1, Math.floor(seconds / 2));
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-6 py-14 text-center" role="status" aria-live="polite">
      <PreparingArt className="w-44" scene={PREPARING_SCENE[preference]} />
      <p className="mt-4 text-lg text-ink">{copy ? copy.title : t.preparing.title}</p>
      <p className="mt-1.5 max-w-sm text-sm text-balance text-graphite">{copy ? copy.text : t.preparing.text(scope.name)}</p>
      <ol className="mt-6 flex w-full max-w-sm items-start">
        {steps.map((step, i) => {
          const done = i < current;
          const now = i === current;
          return (
            <li key={step} className="relative flex flex-1 flex-col items-center gap-2">
              {/* 和前一步之间的连线: 前一步做完了就变成绿色 */}
              {i > 0 && (
                <span
                  aria-hidden="true"
                  className={`absolute top-3 right-[calc(50%+18px)] left-[calc(-50%+18px)] h-px transition-colors duration-300 ${i <= current ? "bg-ok/40" : "bg-line-strong"}`}
                />
              )}
              <span
                className={`grid size-6 place-items-center rounded-full text-[11px] transition-colors duration-300 ${done ? "bg-ok/15 text-ok" : now ? "bg-brand/12 text-brand" : "bg-line text-graphite/60"}`}
              >
                {done ? (
                  <CheckIcon className="size-3.5" />
                ) : now ? (
                  <span className="flex items-center gap-[3px]" aria-hidden="true">
                    <TypingDots className="size-[3px] bg-brand" />
                  </span>
                ) : (
                  i + 1
                )}
              </span>
              <span className={`text-xs transition-colors duration-300 ${now ? "text-ink" : done ? "text-graphite" : "text-graphite/60"}`}>{step}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
