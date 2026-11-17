"use client";

/** 快速检查 (选择题): 选一个 → Check answer → 对 / 不对 + 讲解 + 原文 → 下一题. 判卷不调模型 (答案随题生成) */

import { useState } from "react";
import { useT } from "@/components/layout/locale-provider";
import { Button } from "@/components/ui/button";
import { CheckIcon } from "@/components/ui/icons";
import type { ChoiceQuestion } from "../utils/model";
import { Explanation, Footer, Prompt } from "./step-parts";

export function ChoiceStep({
  number,
  from,
  question,
  last,
  askAbout,
  onNext,
}: {
  number: number;
  from?: string;
  question: ChoiceQuestion;
  last: boolean;
  askAbout: (text: string) => string;
  onNext: (right: boolean) => void;
}) {
  const t = useT().learn;
  const [picked, setPicked] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
  const right = picked === question.answer;

  return (
    <>
      <Prompt number={number} from={from}>
        {question.prompt}
      </Prompt>
      <div role="radiogroup" aria-label={t.choice.choices} className="mt-4 space-y-2">
        {question.choices.map((c, i) => {
          const isAnswer = i === question.answer;
          const isPicked = i === picked;
          // 判过之后: 正确答案绿色; 选错的那个划掉变灰; 其他的不动
          const tone = checked
            ? isAnswer
              ? "border-ok/40 bg-ok/8 text-ink"
              : isPicked
                ? "border-line text-graphite line-through"
                : "border-line text-graphite"
            : isPicked
              ? "border-brand/50 bg-brand-wash text-ink"
              : "border-line-strong text-ink hover:border-graphite/40";
          const letter = checked && isAnswer ? "bg-ok text-on-fill border-ok" : !checked && isPicked ? "bg-brand text-on-fill border-brand" : "border-line text-graphite";
          return (
            <button
              key={i}
              type="button"
              role="radio"
              aria-checked={isPicked}
              disabled={checked}
              onClick={() => setPicked(i)}
              className={`flex w-full items-center gap-3 rounded-xl border px-3.5 py-3 text-left text-base transition focus-ring disabled:cursor-default ${tone}`}
            >
              <span className={`grid size-6 shrink-0 place-items-center rounded-full border font-mono text-xs no-underline ${letter}`}>
                {checked && isAnswer ? <CheckIcon className="size-3.5" /> : String.fromCharCode(65 + i)}
              </span>
              {c}
            </button>
          );
        })}
      </div>

      {checked ? (
        <Explanation
          icon={right ? "right" : "again"}
          lead={right ? t.choice.right : t.choice.wrong}
          question={question}
          last={last}
          askAbout={askAbout}
          onNext={() => onNext(right)}
        />
      ) : (
        <Footer>
          <Button variant="ghost" size="sm" onClick={() => onNext(false)}>
            {t.round.skip}
          </Button>
          <Button size="sm" disabled={picked === null} onClick={() => setChecked(true)}>
            {t.choice.check}
          </Button>
        </Footer>
      )}
    </>
  );
}
