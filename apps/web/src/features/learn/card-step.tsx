"use client";

import { useState } from "react";
import { FolioFaceArt, SparkleMark } from "@/components/illustrations/scenes";
import { Button } from "@/components/ui/button";
import { RetryIcon } from "@/components/ui/icons";
import type { FlashCard } from "./model";
import { SourceQuote } from "./parts";

const RATINGS = [
  { mood: "sad", label: "Still learning", knew: false },
  { mood: "happy", label: "Almost", knew: false },
  { mood: "wow", label: "Knew it", knew: true },
] as const;

/**
 * 闪卡: 后面垫两张往两边斜着散开的卡 (一摞的感觉), 前面一张薰衣草紫的卡 (flashcard token, 比品牌紫浅一档),
 * 点一下 3D 翻到背面 (白底答案).
 * 翻过来之后: 卡片下面是原文引用 (这张卡从哪来的), 再下面是三个自评按钮. 没翻之前可以 "Skip this card".
 */
export function CardStep({
  number,
  total,
  label,
  card,
  onNext,
}: {
  number: number;
  total: number;
  /** 卡片左上角的小字: 练的是什么 */
  label: string;
  card: FlashCard;
  onNext: (right: boolean) => void;
}) {
  const [flipped, setFlipped] = useState(false);

  return (
    <>
      <div className="relative mx-auto max-w-md px-3 pt-3 pb-5">
        {/* 后面的两张: 往两边斜着散开, 露出边角, 像一摞卡片 */}
        <span aria-hidden="true" className="absolute inset-x-3 top-3 bottom-5 -translate-x-3 translate-y-2 -rotate-6 rounded-3xl bg-art-lilac/45" />
        <span aria-hidden="true" className="absolute inset-x-3 top-3 bottom-5 translate-x-3 translate-y-1 rotate-4 rounded-3xl bg-art-sky/55" />
        <button
          type="button"
          onClick={() => setFlipped(!flipped)}
          aria-label={flipped ? "Show the question" : "Show the answer"}
          className="group relative block h-72 w-full rounded-3xl perspective-[1200px] focus-ring"
        >
          <span
            className={`relative block size-full transition-transform duration-500 ease-out transform-3d ${flipped ? "rotate-y-180" : ""}`}
          >
            {/* 正面: 薰衣草紫 + 右下角一个很淡的大问号 + 两颗小星星 */}
            <span className="absolute inset-0 flex flex-col overflow-hidden rounded-3xl bg-flashcard p-6 text-left text-on-fill shadow-[0_20px_40px_-14px_color-mix(in_srgb,var(--color-brand)_55%,transparent)] backface-hidden">
              <span aria-hidden="true" className="absolute -right-3 -bottom-16 text-[15rem] leading-none font-medium opacity-10">
                ?
              </span>
              <SparkleMark className="absolute top-6 right-8 w-4" />
              <SparkleMark color="sky" className="absolute top-12 right-5 w-2" />
              <span className="font-mono text-xs opacity-75">
                {label} · {number} / {total}
              </span>
              <span className="relative my-auto pr-6 text-2xl leading-snug tracking-[-0.01em]">{card.front}</span>
              <span className="relative inline-flex items-center gap-1.5 self-start rounded-full bg-on-fill/15 px-3 py-1.5 text-sm">
                <RetryIcon className="size-3.5" />
                Tap to see the answer
              </span>
            </span>
            {/* 背面: 白底, 和页面的卡片同一种 */}
            <span className="absolute inset-0 flex flex-col rounded-3xl border border-line bg-surface p-6 text-left shadow-composer backface-hidden rotate-y-180">
              <span className="font-mono text-xs text-brand">Answer</span>
              <span className="my-auto text-xl leading-snug text-ink">{card.back}</span>
              <span className="inline-flex items-center gap-1.5 self-start rounded-full bg-canvas px-3 py-1.5 text-sm text-graphite">
                <RetryIcon className="size-3.5" />
                See the question
              </span>
            </span>
          </span>
        </button>
      </div>

      {flipped ? (
        <div className="mx-auto mt-4 max-w-md animate-tab-in">
          <p className="mb-2 text-sm text-graphite">From your documents</p>
          {card.sources.map((s, i) => (
            <SourceQuote key={s.name + i} index={i + 1} source={s} />
          ))}
          <p className="mt-5 text-center text-sm text-graphite">
            How well did you know it? <span className="text-ink">Pick one to go to the next card.</span>
          </p>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {RATINGS.map((r) => (
              <button
                key={r.mood}
                type="button"
                onClick={() => onNext(r.knew)}
                className="group flex flex-col items-center gap-1.5 rounded-2xl border border-line py-3 text-sm text-graphite transition hover:border-brand/50 hover:bg-brand-wash hover:text-ink focus-ring"
              >
                <FolioFaceArt mood={r.mood} className="w-10 transition-transform duration-200 group-hover:-translate-y-0.5" />
                {r.label}
              </button>
            ))}
          </div>
        </div>
      ) : (
        // 正面: 一句提示 + Skip (和快速检查, 用自己的话讲一样: 不想答这一张就跳过, 算作 "值得再看看")
        <div className="mt-4 flex flex-col items-center gap-1">
          <p className="text-center text-sm text-graphite">Think of the answer first, then tap the card to check it.</p>
          <Button variant="ghost" size="sm" onClick={() => onNext(false)}>
            Skip this card
          </Button>
        </div>
      )}
    </>
  );
}
