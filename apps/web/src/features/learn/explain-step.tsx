"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import type { ExplainQuestion } from "./model";
import { CitedText, ResultMark } from "./parts";
import { Explanation, Footer, Prompt } from "./step-parts";

/** 用自己的话讲: 作答 → 讲到了 / 漏了 + 追问 → 回答追问 → 讲解. 追问只有一次 */
export function ExplainStep({
  number,
  from,
  question,
  last,
  askAbout,
  onNext,
}: {
  number: number;
  from?: string;
  question: ExplainQuestion;
  last: boolean;
  askAbout: (text: string) => string;
  onNext: (right: boolean) => void;
}) {
  const [stage, setStage] = useState<"answer" | "followUp" | "done">("answer");
  const [answer, setAnswer] = useState("");
  const [followUp, setFollowUp] = useState("");

  return (
    <>
      <Prompt number={number} from={from}>
        {question.prompt}
      </Prompt>

      {stage === "answer" ? (
        <>
          <Textarea
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            rows={4}
            placeholder="Write it the way you'd explain it to a friend…"
            aria-label="Your answer"
            className="mt-4"
          />
          <Footer>
            <Button variant="ghost" size="sm" onClick={() => onNext(false)}>
              I&apos;m not sure
            </Button>
            <Button size="sm" disabled={!answer.trim()} onClick={() => setStage("followUp")}>
              Submit
            </Button>
          </Footer>
        </>
      ) : (
        <div className="mt-4 animate-tab-in space-y-4">
          <p className="rounded-xl bg-bubble px-4 py-3 text-sm leading-relaxed text-ink">{answer}</p>
          <div className="flex gap-3">
            <ResultMark right />
            <div>
              <p className="text-sm text-graphite">You covered</p>
              <p className="mt-0.5 text-base leading-relaxed text-ink">
                <CitedText text={question.covered} />
              </p>
            </div>
          </div>
          <div className="flex gap-3">
            <ResultMark right={false} />
            <div>
              <p className="text-sm text-graphite">One thing missing</p>
              <p className="mt-0.5 text-base leading-relaxed text-ink">
                <CitedText text={question.missing} />
              </p>
            </div>
          </div>

          {stage === "followUp" ? (
            <div className="rounded-2xl border border-brand/20 bg-brand-wash p-4">
              <p className="font-mono text-xs text-brand">Follow-up</p>
              <p className="mt-1 text-base text-ink">{question.followUp}</p>
              <Textarea
                value={followUp}
                onChange={(e) => setFollowUp(e.target.value)}
                rows={2}
                placeholder="A sentence or two is enough"
                aria-label="Your answer to the follow-up"
                className="mt-3"
              />
              <div className="mt-3 flex justify-end gap-2">
                <Button variant="ghost" size="sm" onClick={() => setStage("done")}>
                  Skip follow-up
                </Button>
                <Button size="sm" disabled={!followUp.trim()} onClick={() => setStage("done")}>
                  Answer
                </Button>
              </div>
            </div>
          ) : (
            <Explanation
              icon={followUp.trim() ? "right" : "again"}
              lead={followUp.trim() ? "That's the missing piece." : "Here's the missing piece:"}
              question={question}
              last={last}
              askAbout={askAbout}
              onNext={() => onNext(Boolean(followUp.trim()))}
            />
          )}
        </div>
      )}
    </>
  );
}

// 自评: 三个 Folio 表情. 只有 "Knew it" 算记住了; 另外两个在收获里列为 "值得再看看"
