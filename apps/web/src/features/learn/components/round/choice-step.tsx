"use client";

/**
 * 快速检查 (选择题): 选一个 → Check answer → 交给后端判 → 对 / 不对 + 讲解 + 原文 → 下一题.
 * 正确答案不在题目里 (交了才从批改里拿到), 开发者工具里也看不到.
 */

import { useState } from "react";
import { useT } from "@/components/layout/locale-provider";
import { Button } from "@/components/ui/button";
import { CheckIcon } from "@/components/ui/icons";
import type { LearnQuestion, LearnRound } from "@/lib/api/client";
import type { Send } from "./round";
import { Explanation, Footer, Prompt } from "./step-parts";

export function ChoiceStep({
  number,
  from,
  question,
  last,
  askAbout,
  send,
  advance,
}: {
  number: number;
  from?: string;
  question: LearnQuestion;
  last: boolean;
  askAbout: (text: string) => string;
  send: Send;
  advance: (next: LearnRound) => void;
}) {
  const t = useT().learn;
  const [picked, setPicked] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  // 交了以后后端返回的状态: 里面的 feedback 是这一题的批改, question 是下一题
  const [result, setResult] = useState<LearnRound | null>(null);
  const feedback = result?.feedback;
  const checked = Boolean(feedback);
  const answer = feedback ? Number(feedback.correct_answer) : null;

  async function submit(value: string, skip = false) {
    setBusy(true);
    const next = await send(value);
    setBusy(false);
    if (!next) return;
    if (skip) advance(next); // 跳过: 不看讲解, 直接下一题
    else setResult(next);
  }

  return (
    <>
      <Prompt number={number} from={from}>
        {question.prompt}
      </Prompt>
      <div role="radiogroup" aria-label={t.choice.choices} className="mt-4 space-y-2">
        {(question.choices ?? []).map((c, i) => {
          const isAnswer = i === answer;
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
              disabled={checked || busy}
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

      {feedback && result ? (
        <Explanation
          icon={feedback.right ? "right" : "again"}
          lead={feedback.right ? t.choice.right : t.choice.wrong}
          feedback={feedback}
          last={last}
          askAbout={askAbout}
          onNext={() => advance(result)}
        />
      ) : (
        <Footer>
          <Button variant="ghost" size="sm" disabled={busy} onClick={() => submit("", true)}>
            {t.round.skip}
          </Button>
          <Button size="sm" disabled={picked === null || busy} onClick={() => submit(String(picked))}>
            {t.choice.check}
          </Button>
        </Footer>
      )}
    </>
  );
}
