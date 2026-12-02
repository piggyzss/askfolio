/**
 * 一次提问的状态机 (手机端): 发请求 → 读 SSE 流 → 结束 / 出错 / 被中止. 和网页的 use-ask-stream.ts 同一套事件:
 *   sources  这次能引用的来源 (回答里的 [n] 对应其中的 n)
 *   delta    回答的一小段字
 *   done     结束 (stop_reason: 正常 / 太长被截断 / 模型拒答)
 *   error    流开始之后出的错 (流开始之前的错是普通 JSON + 错误状态码)
 * 读流用 expo/fetch (api/client.ts 的 askStream): 响应体能边到边读, 字一段段出来.
 * 模型那边人多 (503 带 retry_after): 流开始之前的这种错误等几秒自动重试一次 (和网页一样, core 的 autoRetryDelay).
 * 星星 (features.stars): 问完一次刷新余额; 星星不够 (details.quota.kind = stars) 时 outOfStars = true, 页面打开「星星在休息」的抽屉.
 */

import { type AnswerSource, autoRetryDelay, limitMessage, limitOf, toErrorBody } from "@askfolio/core/api";
import { createSseParser, readAskEvent, stopNote } from "@askfolio/core/sse";
import { useEffect, useRef, useState } from "react";
import { askStream } from "@/api/client";
import { refreshStars } from "@/features/stars/store";
import { useT } from "@/i18n";

export type AskPhase = "idle" | "streaming" | "done" | "error";


export function useAsk(kbId: string | null) {
  const dict = useT();
  const t = dict.ask.stream;
  const [question, setQuestion] = useState<string | null>(null);
  const [answer, setAnswer] = useState("");
  const [sources, setSources] = useState<AnswerSource[]>([]);
  const [phase, setPhase] = useState<AskPhase>("idle");
  const [note, setNote] = useState<string | null>(null);
  const [outOfStars, setOutOfStars] = useState(false);
  const controllerRef = useRef<AbortController | null>(null);

  // 离开页面 / 换知识库: 停下正在出的回答 (后端跟着停下, 不再计费), 收起这一问
  useEffect(() => {
    reset();
    return () => controllerRef.current?.abort();
  }, [kbId]);

  function reset() {
    controllerRef.current?.abort();
    controllerRef.current = null;
    setQuestion(null);
    setAnswer("");
    setSources([]);
    setPhase("idle");
    setNote(null);
  }

  function finish(next: AskPhase, message: string | null) {
    setPhase(next);
    setNote(message);
  }

  // 对外只给 ask(q): retried 是自动重试时自己用的 (不让按钮的事件对象被误当成它)
  const ask = (q: string) => run(q, false);

  async function run(q: string, retried: boolean) {
    if (!kbId) return;
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setQuestion(q);
    setAnswer("");
    setSources([]);
    finish("streaming", null);

    try {
      const res = await askStream(kbId, q, controller.signal);
      if (!res.ok || !res.body) {
        const error = toErrorBody(await res.json().catch(() => null), res.status);
        const delay = retried ? null : autoRetryDelay(error);
        if (delay === null) {
          if (limitOf(error)?.kind === "stars") {
            setOutOfStars(true);
            void refreshStars();
          }
          return finish("error", limitMessage(error, dict));
        }
        await waitUnlessAborted(delay, controller.signal); // 等的时候离开了页面: 抛出, 走下面的「被中止」
        return void run(q, true);
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      const push = createSseParser();
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        for (const raw of push(decoder.decode(value, { stream: true }))) {
          const e = readAskEvent(raw);
          if (e?.kind === "unreadable") {
            controller.abort(); // 后面的也不可信了: 断开, 上游跟着停下
            return finish("error", t.unreadable);
          }
          if (e?.kind === "sources") setSources(e.items);
          else if (e?.kind === "delta") setAnswer((prev) => prev + e.text);
          else if (e?.kind === "done") {
            void refreshStars(); // 花了一颗: 小胶囊、「我的」的方块跟着变
            return finish("done", stopNote(e.stopReason, t));
          }
          else if (e?.kind === "error") return finish("error", limitMessage(toErrorBody(e.body, res.status), dict));
        }
      }
      finish("error", t.dropped);
    } catch {
      if (controller.signal.aborted) {
        if (controllerRef.current === controller) finish("done", t.stopped);
      } else finish("error", t.unreachable);
    } finally {
      if (controllerRef.current === controller) controllerRef.current = null;
    }
  }

  return { question, answer, sources, phase, note, ask, stop: () => controllerRef.current?.abort(), reset, outOfStars, closeOutOfStars: () => setOutOfStars(false) };
}

/** 等 ms 毫秒; 中途被中止就抛错 (和 fetch 被中止一样) */
function waitUnlessAborted(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => {
      clearTimeout(timer);
      reject(signal.reason);
    }, { once: true });
  });
}
