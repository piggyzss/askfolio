"use client";

/**
 * 一套模拟卷 (/kb/{id}/exam/{examId}): 没交卷时作答 (计时), 交了卷看分数和每题解析.
 *
 * 计时只是提醒: 时间到了不强制交卷 (自己练, 不是考试), 顶上的倒计时变成「时间到了」.
 * 开始时间记在浏览器里 (localStorage, 按卷子 id), 刷新页面不会重新计时; 读不到就从打开页面算起.
 * 作答也存在浏览器里, 刷新不丢; 交卷后清掉.
 */

import { useEffect, useMemo, useState } from "react";
import { errorMessage } from "@askfolio/core/api";
import { useT } from "@/components/layout/locale-provider";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { panelClasses } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { Exam } from "@/lib/api/client";
import { routes } from "@/lib/routes";
import Link from "next/link";
import { submitExamAction } from "../actions";

type Result = NonNullable<Exam["result"]>;

function stored<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function save(key: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // 隐私模式等读写不了: 只是刷新会丢, 不影响作答
  }
}

export function ExamPaper({ exam }: { exam: Exam }) {
  return exam.result ? <ExamResultView exam={exam} result={exam.result} /> : <Answering exam={exam} />;
}

function Answering({ exam }: { exam: Exam }) {
  const dict = useT();
  const t = dict.learn.exam;
  const keys = { answers: `askfolio.exam.${exam.id}.answers`, start: `askfolio.exam.${exam.id}.start` };
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [start, setStart] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setAnswers(stored(keys.answers, {}));
    const s = stored<number | null>(keys.start, null) ?? Date.now();
    save(keys.start, s);
    setStart(s);
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 只在打开这套卷子时读一次
  }, [exam.id]);

  const answer = (id: string, value: string) =>
    setAnswers((a) => {
      const next = { ...a, [id]: value };
      save(keys.answers, next);
      return next;
    });

  const all = exam.parts.flatMap((p) => p.questions);
  const unanswered = all.filter((q) => !answers[q.id]?.trim()).length;
  const left = start === null ? exam.minutes * 60 : Math.max(0, exam.minutes * 60 - Math.floor((now - start) / 1000));

  async function submit() {
    if (unanswered > 0 && !window.confirm(t.confirmSubmit(unanswered))) return;
    setBusy(true);
    setError(null);
    const r = await submitExamAction(exam.kb_id, exam.id, answers);
    if (r.ok) {
      save(keys.answers, null);
      save(keys.start, null);
    } else {
      setBusy(false);
      setError(errorMessage(r.error, dict));
    }
  }

  return (
    <div className="space-y-6">
      <div className="sticky top-(--header-h) z-10 -mx-1 flex items-center justify-between rounded-full border border-line bg-surface px-4 py-2 shadow-card">
        <span className={`font-mono text-sm ${left === 0 ? "text-warn" : "text-ink"}`} role="timer">
          {left === 0 ? t.timeUp : t.timeLeft(clock(left))}
        </span>
        <span className="font-mono text-xs text-graphite">
          {all.length - unanswered} / {all.length}
        </span>
      </div>

      {exam.parts.map((part, pi) => (
        <section key={pi} className={`${panelClasses} p-5 md:p-6`}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-lg font-medium text-ink">{part.title}</h2>
            <span className="font-mono text-xs text-graphite">{t.pointsEach(part.points)}</span>
          </div>
          {part.instructions && <p className="mt-1 text-sm text-graphite">{part.instructions}</p>}
          <ol className="mt-5 space-y-6">
            {part.questions.map((q, qi) => (
              <li key={q.id}>
                <p className="text-base leading-relaxed text-ink">
                  <span className="mr-2 font-mono text-sm text-graphite">{qi + 1}.</span>
                  {q.prompt}
                </p>
                <div className="mt-3">
                  {part.kind === "choice" || part.kind === "true_false" ? (
                    <Options
                      name={q.id}
                      value={answers[q.id] ?? ""}
                      onChange={(v) => answer(q.id, v)}
                      options={
                        part.kind === "choice"
                          ? (q.options ?? []).map((o, i) => ({ value: "ABCD"[i], label: `${"ABCD"[i]}. ${o}` }))
                          : [
                              { value: "true", label: t.trueLabel },
                              { value: "false", label: t.falseLabel },
                            ]
                      }
                    />
                  ) : part.kind === "fill_blank" ? (
                    <Input
                      aria-label={t.blank}
                      placeholder={t.blank}
                      value={answers[q.id] ?? ""}
                      onChange={(e) => answer(q.id, e.target.value)}
                      className="max-w-sm"
                    />
                  ) : (
                    <textarea
                      aria-label={t.blank}
                      placeholder={t.blank}
                      rows={4}
                      value={answers[q.id] ?? ""}
                      onChange={(e) => answer(q.id, e.target.value)}
                      className="w-full rounded-xl border border-line-strong bg-surface px-3 py-2 text-base text-ink outline-none focus:border-brand"
                    />
                  )}
                </div>
              </li>
            ))}
          </ol>
        </section>
      ))}

      {error && <Alert>{error}</Alert>}
      <div className="flex justify-end">
        <Button onClick={submit} disabled={busy}>
          {busy ? t.submitting : t.submit}
        </Button>
      </div>
    </div>
  );
}

function Options({
  name,
  value,
  onChange,
  options,
}: {
  name: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <div className="grid gap-2 sm:grid-cols-2" role="radiogroup">
      {options.map((o) => (
        <label
          key={o.value}
          className={`flex cursor-pointer items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm transition ${
            value === o.value ? "border-brand bg-brand-wash text-ink" : "border-line text-ink hover:bg-brand-wash"
          }`}
        >
          <input
            type="radio"
            name={name}
            value={o.value}
            checked={value === o.value}
            onChange={() => onChange(o.value)}
            className="mt-0.5 accent-(--color-brand)"
          />
          {o.label}
        </label>
      ))}
    </div>
  );
}

function ExamResultView({ exam, result }: { exam: Exam; result: Result }) {
  const t = useT().learn.exam;
  const byId = useMemo(() => new Map(result.questions.map((q) => [q.id, q])), [result]);
  return (
    <div className="space-y-6">
      <div className={`${panelClasses} flex flex-wrap items-end justify-between gap-4 p-5 md:p-6`}>
        <div>
          <span className="font-mono text-xs text-graphite uppercase">{t.score}</span>
          <p className="mt-1 text-4xl font-normal tracking-[-0.02em] text-ink">{t.scoreOf(result.score, result.max_score)}</p>
        </div>
        <ul className="space-y-1 text-right text-sm text-graphite">
          {result.parts.map((p, i) => (
            <li key={i}>
              {p.title} <span className="font-mono text-ink">{t.scoreOf(p.score, p.max_score)}</span>
            </li>
          ))}
        </ul>
      </div>

      {exam.parts.map((part, pi) => (
        <section key={pi} className={`${panelClasses} p-5 md:p-6`}>
          <h2 className="text-lg font-medium text-ink">{part.title}</h2>
          <ol className="mt-4 divide-y divide-line">
            {part.questions.map((q, qi) => {
              const r = byId.get(q.id);
              if (!r) return null;
              const label = (v: string) =>
                part.kind === "choice" && q.options
                  ? `${v}. ${q.options["ABCD".indexOf(v)] ?? ""}`
                  : part.kind === "true_false"
                    ? v === "true"
                      ? t.trueLabel
                      : v === "false"
                        ? t.falseLabel
                        : v
                    : v;
              return (
                <li key={q.id} className="py-4 first:pt-0 last:pb-0">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-base leading-relaxed text-ink">
                      <span className="mr-2 font-mono text-sm text-graphite">{qi + 1}.</span>
                      {q.prompt}
                    </p>
                    <span className={`shrink-0 font-mono text-sm ${r.correct ? "text-ok" : r.score > 0 ? "text-warn" : "text-danger"}`}>
                      {t.scoreOf(r.score, r.max_score)}
                    </span>
                  </div>
                  <dl className="mt-2 space-y-1 text-sm">
                    <div>
                      <dt className="inline text-graphite">{t.yourAnswer}</dt>
                      <dd className="inline text-ink">{r.answer.trim() ? label(r.answer.trim()) : t.noAnswer}</dd>
                    </div>
                    {!r.correct && (
                      <div>
                        <dt className="inline text-graphite">{t.expected}</dt>
                        <dd className="inline text-ink">{label(r.expected)}</dd>
                      </div>
                    )}
                  </dl>
                  {(r.feedback || r.explanation) && (
                    <p className="mt-2 text-sm text-graphite">{r.feedback || r.explanation}</p>
                  )}
                  {r.source?.doc_id && (
                    <Link
                      href={routes.document(exam.kb_id, r.source.doc_id, {
                        from: r.source.char_start ?? 0,
                        to: r.source.char_end ?? 0,
                      })}
                      className="mt-1 inline-block font-mono text-xs text-graphite hover:text-brand"
                    >
                      {r.source.name}
                      {r.source.highlight ? ` · ${r.source.highlight}` : ""}
                    </Link>
                  )}
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </div>
  );
}

function clock(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}
