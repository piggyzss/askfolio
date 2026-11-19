"use client";

import { useState } from "react";
import { useT } from "@/components/layout/locale-provider";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { MicButton } from "@/components/ui/mic-button";
import type { LearnFollowUp, LearnQuestion, LearnRound } from "@/lib/api/client";
import { CitedText, ResultMark } from "./parts";
import type { Send } from "./round";
import { Explanation, Footer, Prompt, SlowHint } from "./step-parts";

/**
 * 用自己的话讲: 作答 → 后端对照原文批改.
 *   讲全了          → 讲解
 *   漏了要点        → 讲到了什么, 漏了哪方面 + 追问一次 → 回答追问 → 讲解
 * 追问只有一次; "不确定" 和跳过追问都不调模型, 直接算没讲全.
 * 追问的状态在后端 (followUp 来自这一轮的状态): 刷新页面回来, 还停在追问.
 */
export function ExplainStep({
  number,
  from,
  question,
  followUp,
  last,
  askAbout,
  send,
  onFollowUp,
  advance,
  polish,
}: {
  /** 语音作答说完后的校对 (对照这道题的原文改掉听错的字) */
  polish?: (text: string) => Promise<string>;
  number: number;
  from?: string;
  question: LearnQuestion;
  /** 后端在等这道题的追问回答: 讲到了什么, 漏了哪方面, 追问的那一句 */
  followUp?: LearnFollowUp | null;
  last: boolean;
  askAbout: (text: string) => string;
  send: Send;
  /** 后端说漏了要点, 要追问: 把这一轮换成 "在等追问" 的状态 (还是这道题) */
  onFollowUp: (round: LearnRound) => void;
  advance: (next: LearnRound) => void;
}) {
  const t = useT().learn.explain;
  const [answer, setAnswer] = useState("");
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  // 批改完了 (讲全了, 或者追问也答了): 后端返回的状态, feedback 是这一题的批改
  const [result, setResult] = useState<LearnRound | null>(null);
  const feedback = result?.feedback;

  async function submit(value: string, isReply: boolean, skip = false) {
    setBusy(true);
    const next = await send(value, isReply);
    setBusy(false);
    if (!next) return;
    if (skip) advance(next);
    else if (!isReply && next.follow_up && next.index === number - 1) onFollowUp(next);
    else setResult(next);
  }

  // 讲到了 / 漏了: 追问时来自追问, 批改完来自批改 (讲全了时没有 "漏了")
  const covered = followUp?.covered ?? feedback?.covered;
  const missing = followUp?.missing ?? (feedback && !feedback.right ? feedback.missing : null);
  const started = Boolean(followUp || feedback);

  return (
    <>
      <Prompt number={number} from={from}>
        {question.prompt}
      </Prompt>

      {!started ? (
        <>
          <Textarea
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            rows={4}
            placeholder={t.placeholder}
            aria-label={t.answerLabel}
            className="mt-4"
            disabled={busy}
          />
          <Footer>
            <Button variant="ghost" size="sm" disabled={busy} onClick={() => submit("", false, true)}>
              {t.notSure}
            </Button>
            <span className="flex items-center gap-2">
              {/* 语音作答: 浏览器自带的识别, 字接在输入框后面, 能改了再交 (桌面 App 和不支持的浏览器里不出现) */}
              <MicButton value={answer} onChange={setAnswer} disabled={busy} label={t.speak} stopLabel={t.stopSpeaking} errors={t.speechErrors} prompt={question.prompt} langLabel={t.speechLanguage} polish={polish} polishingLabel={t.polishing} />
              <Button size="sm" disabled={!answer.trim() || busy} onClick={() => submit(answer, false)}>
                {t.submit}
              </Button>
            </span>
          </Footer>
          <SlowHint active={busy} />
        </>
      ) : (
        <div className="mt-4 animate-tab-in space-y-4">
          {/* 刷新页面回到追问时, 第一次写的那段已经不在浏览器里了: 不显示 */}
          {answer && <p className="rounded-xl bg-bubble px-4 py-3 text-sm leading-relaxed text-ink">{answer}</p>}
          {covered && (
            <div className="flex gap-3">
              <ResultMark right />
              <div>
                <p className="text-sm text-graphite">{t.covered}</p>
                <p className="mt-0.5 text-base leading-relaxed text-ink">
                  <CitedText text={covered} />
                </p>
              </div>
            </div>
          )}
          {missing && (
            <div className="flex gap-3">
              <ResultMark right={false} />
              <div>
                <p className="text-sm text-graphite">{t.missing}</p>
                <p className="mt-0.5 text-base leading-relaxed text-ink">
                  <CitedText text={missing} />
                </p>
              </div>
            </div>
          )}

          {feedback && result ? (
            <Explanation
              icon={feedback.right ? "right" : "again"}
              lead={feedback.right ? t.gotIt : t.missingPiece}
              feedback={feedback}
              last={last}
              askAbout={askAbout}
              onNext={() => advance(result)}
            />
          ) : (
            followUp && (
              <div className="rounded-2xl border border-brand/20 bg-brand-wash p-4">
                <p className="font-mono text-xs text-brand">{t.followUp}</p>
                <p className="mt-1 text-base text-ink">{followUp.question}</p>
                <Textarea
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  rows={2}
                  placeholder={t.followUpPlaceholder}
                  aria-label={t.followUpLabel}
                  className="mt-3"
                  disabled={busy}
                />
                <div className="mt-3 flex items-center justify-end gap-2">
                  <MicButton value={reply} onChange={setReply} disabled={busy} label={t.speak} stopLabel={t.stopSpeaking} errors={t.speechErrors} prompt={question.prompt} langLabel={t.speechLanguage} polish={polish} polishingLabel={t.polishing} />
                  <Button variant="ghost" size="sm" disabled={busy} onClick={() => submit("", true)}>
                    {t.skipFollowUp}
                  </Button>
                  <Button size="sm" disabled={!reply.trim() || busy} onClick={() => submit(reply, true)}>
                    {t.answer}
                  </Button>
                </div>
                <SlowHint active={busy} onTint />
              </div>
            )
          )}
        </div>
      )}
    </>
  );
}
