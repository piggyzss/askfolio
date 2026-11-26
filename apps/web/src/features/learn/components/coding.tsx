"use client";

/**
 * 编程题 (后端 app/modules/learn/coding/, 代码在沙箱里跑 app/sandbox/):
 *
 *   CodingStart     「出一道题」→ 出好了跳到这道题的页面 (参考答案已经在沙箱里跑通了自己的测试)
 *   CodingWorkspace 题目 + 两条例子 → 写代码 (等宽的文本框, Tab 插四个空格) → 「运行测试」
 *                   → 每条测试过没过: 例子给看输入、期望、实际; 隐藏的只有对错和异常
 *                   → 没全过: 一句提示 (不给答案); 全过: 解题思路
 * 写到一半的代码存在浏览器里 (按题目 id), 刷新不丢.
 */

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { errorMessage } from "@askfolio/core/api";
import { useT } from "@/components/layout/locale-provider";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { panelClasses } from "@/components/ui/card";
import type { CodingExercise, CodingResult } from "@/lib/api/client";
import { routes } from "@/lib/routes";
import { createCodingAction, submitCodeAction } from "../actions";

export function CodingStart({ kbId, label, secondary = false }: { kbId: string; label?: string; secondary?: boolean }) {
  const dict = useT();
  const t = dict.learn.coding;
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start() {
    setBusy(true);
    setError(null);
    const r = await createCodingAction(kbId);
    if (r.ok) router.push(routes.codingExercise(kbId, r.data.id));
    else {
      setBusy(false);
      setError(errorMessage(r.error, dict));
    }
  }

  return (
    <div className="space-y-3">
      <Button variant={secondary ? "secondary" : "primary"} onClick={() => void start()} disabled={busy}>
        {label ?? t.start}
      </Button>
      {busy && <p className="text-sm text-graphite">{t.starting}</p>}
      {error && <Alert>{error}</Alert>}
    </div>
  );
}

export function CodingWorkspace({ exercise }: { exercise: CodingExercise }) {
  const dict = useT();
  const t = dict.learn.coding;
  const key = `askfolio.coding.${exercise.id}`;
  const [code, setCode] = useState(exercise.last_code ?? exercise.starter_code);
  const [result, setResult] = useState<CodingResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(key);
      if (saved) setCode(saved);
    } catch {
      // 读不到浏览器存储: 用服务端的
    }
  }, [key]);

  function edit(value: string) {
    setCode(value);
    try {
      localStorage.setItem(key, value);
    } catch {
      // 存不了就算了, 只是刷新会丢
    }
  }

  async function run() {
    setBusy(true);
    setError(null);
    const r = await submitCodeAction(exercise.id, code);
    setBusy(false);
    if (r.ok) setResult(r.data);
    else setError(errorMessage(r.error, dict));
  }

  return (
    <div className="space-y-5">
      <div className={`${panelClasses} space-y-4 p-5 md:p-6`}>
        <p className="font-mono text-xs text-graphite">{t.from(exercise.section_title)}</p>
        <p className="text-base leading-relaxed whitespace-pre-wrap text-ink">{exercise.prompt}</p>
        <div>
          <p className="font-mono text-xs text-graphite uppercase">{t.examples}</p>
          <ul className="mt-1.5 space-y-1 font-mono text-sm text-ink">
            {exercise.examples.map((e) => (
              <li key={e.call}>
                {e.call} <span className="text-graphite">→</span> {e.expected}
              </li>
            ))}
          </ul>
          <p className="mt-2 font-mono text-xs text-graphite">{t.tests(exercise.test_count)}</p>
        </div>
      </div>

      <textarea
        aria-label="code"
        spellCheck={false}
        value={code}
        onChange={(e) => edit(e.target.value)}
        onKeyDown={(e) => {
          // Tab 插四个空格, 不跳出输入框
          if (e.key === "Tab" && !e.shiftKey) {
            e.preventDefault();
            const el = e.currentTarget;
            const { selectionStart: s, selectionEnd: end } = el;
            const next = `${code.slice(0, s)}    ${code.slice(end)}`;
            edit(next);
            requestAnimationFrame(() => el.setSelectionRange(s + 4, s + 4));
          }
        }}
        rows={14}
        className="w-full rounded-xl border border-line-strong bg-surface px-4 py-3 font-mono text-sm leading-relaxed text-ink outline-none focus:border-brand"
      />

      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={() => void run()} disabled={busy || !code.trim()}>
          {busy ? t.running : t.run}
        </Button>
        {result && (
          <span className={`text-sm ${result.solved && result.passed === result.total ? "text-ok" : "text-graphite"}`}>
            {result.passed === result.total ? t.solved : t.passed(result.passed, result.total)}
          </span>
        )}
      </div>
      {error && <Alert>{error}</Alert>}

      {result && (
        <div className={`${panelClasses} space-y-3 p-5`}>
          {result.timed_out && <p className="text-sm text-danger">{t.timedOut}</p>}
          <ul className="space-y-1.5 font-mono text-sm">
            {result.tests.map((r) => (
              <li key={r.index} className={r.ok ? "text-ok" : "text-danger"}>
                {r.ok ? "✓" : "✗"}{" "}
                <span className="text-ink">{r.visible ? r.call : t.hidden(r.index + 1)}</span>
                {r.visible && !r.ok && (
                  <span className="text-graphite">
                    {" "}
                    — {t.expected} {r.expected}
                    {r.got !== null && r.got !== undefined && `, ${t.got} ${r.got}`}
                  </span>
                )}
                {r.error && !result.timed_out && <span className="text-graphite"> — {r.error}</span>}
              </li>
            ))}
          </ul>
          {result.hint && (
            <p className="text-sm text-ink">
              <span className="font-mono text-xs text-graphite uppercase">{t.hint} </span>
              {result.hint}
            </p>
          )}
          {result.explanation && (
            <p className="text-sm text-ink">
              <span className="font-mono text-xs text-graphite uppercase">{t.idea} </span>
              {result.explanation}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
