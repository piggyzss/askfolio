"use client";

/**
 * 间隔重复复习 (/kb/{id}/review): 今天到期的卡片一张一张练 (后端 app/modules/learn/review/, FSRS 排期).
 *
 *   选择题           选一个 → 马上显示对错和讲解 (按对错评分: 对 = 记得, 错 = 忘了) → 下一张
 *   闪卡 / 用自己的话讲  先想 → 「看答案」→ 背面或要点 + 讲解 → 自己评四档 (忘了 / 有点难 / 记得 / 很简单)
 *
 * 不调模型: 复习的是以前答过的题 (完整存在卡片上), 评分后后端算出下次什么时候再见.
 */

import Link from "next/link";
import { useState } from "react";
import { errorMessage } from "@askfolio/core/api";
import { formatRelative } from "@askfolio/core/format";
import { useLocale, useT } from "@/components/layout/locale-provider";
import { Alert } from "@/components/ui/alert";
import { Button, buttonClasses } from "@/components/ui/button";
import { panelClasses } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { CheckIcon } from "@/components/ui/icons";
import type { ReviewCard, ReviewDeck, ReviewOutcome } from "@/lib/api/client";
import { routes } from "@/lib/routes";
import { reviewCardAction } from "../../actions";

const RATINGS = ["again", "hard", "good", "easy"] as const;

export function ReviewSession({ deck, kbId }: { deck: ReviewDeck; kbId: string }) {
  const dict = useT();
  const t = dict.learn.review;
  const [index, setIndex] = useState(0);
  const [done, setDone] = useState(0);
  const card = deck.cards[index];

  if (!card) {
    return (
      <EmptyState icon={<CheckIcon className="size-5" />} title={t.doneTitle} action={
        <Link href={routes.knowledgeBase(kbId)} className={buttonClasses("secondary", "sm")}>
          {t.backToKb}
        </Link>
      }>
        {t.doneBody(done)}
      </EmptyState>
    );
  }

  return (
    <div className="space-y-4">
      <p className="font-mono text-xs text-graphite">{t.progress(index + 1, deck.cards.length)}</p>
      <CardView
        key={card.id}
        card={card}
        onNext={() => {
          setDone(done + 1);
          setIndex(index + 1);
        }}
      />
    </div>
  );
}

function CardView({ card, onNext }: { card: ReviewCard; onNext: () => void }) {
  const dict = useT();
  const t = dict.learn.review;
  const locale = useLocale();
  const [revealed, setRevealed] = useState(false);
  const [chosen, setChosen] = useState<number | null>(null);
  const [outcome, setOutcome] = useState<ReviewOutcome | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(body: { choice?: number; rating?: (typeof RATINGS)[number] }) {
    setBusy(true);
    setError(null);
    const r = await reviewCardAction(card.id, { rating: body.rating ?? "good", choice: body.choice ?? null });
    setBusy(false);
    if (!r.ok) return setError(errorMessage(r.error, dict));
    setOutcome(r.data);
    // 自己评的: 评完直接下一张; 选择题: 先看对错和讲解, 再点「下一张」
    if (card.kind !== "choice") onNext();
  }

  const isChoice = card.kind === "choice" && card.choices;
  return (
    <div className={`${panelClasses} space-y-5 p-5 md:p-6`}>
      <p className="text-lg leading-relaxed text-ink">{card.prompt}</p>

      {isChoice ? (
        <div className="grid gap-2">
          {card.choices!.map((c, i) => {
            const correct = outcome && i === card.answer;
            const picked = chosen === i;
            return (
              <button
                key={i}
                type="button"
                disabled={busy || outcome !== null}
                onClick={() => {
                  setChosen(i);
                  void send({ choice: i });
                }}
                className={`rounded-xl border px-4 py-3 text-left text-sm transition ${
                  correct
                    ? "border-ok bg-ok/8 text-ink"
                    : picked && outcome
                      ? "border-danger bg-danger/8 text-ink"
                      : "border-line text-ink hover:bg-brand-wash"
                }`}
              >
                {c}
              </button>
            );
          })}
        </div>
      ) : revealed ? (
        <div className="rounded-xl bg-canvas px-4 py-3">
          <p className="font-mono text-xs text-graphite uppercase">{t.keyPoints}</p>
          <p className="mt-1 text-sm leading-relaxed text-ink">{String(card.answer)}</p>
        </div>
      ) : (
        <Button variant="secondary" onClick={() => setRevealed(true)}>
          {t.showAnswer}
        </Button>
      )}

      {(outcome || revealed) && card.explanation && (
        <p className="text-sm leading-relaxed text-graphite">{card.explanation.replace(/\s*\[\d+\]/g, "")}</p>
      )}

      {error && <Alert>{error}</Alert>}

      {isChoice && outcome && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className={`text-sm ${outcome.right ? "text-ok" : "text-danger"}`}>
            {outcome.right ? t.right : t.wrong} · {t.nextIn(formatRelative(outcome.next_due, locale))}
          </span>
          <Button onClick={onNext}>{t.next}</Button>
        </div>
      )}

      {!isChoice && revealed && (
        <div>
          <p className="text-sm text-graphite">{t.rate}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {RATINGS.map((r) => (
              <Button key={r} variant={r === "good" ? "primary" : "secondary"} size="sm" disabled={busy} onClick={() => void send({ rating: r })}>
                {t.ratings[r]}
              </Button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
