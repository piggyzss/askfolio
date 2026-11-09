"use client";

/**
 * 一次提问的状态机: 发请求 → 读 SSE 流 → 结束 / 出错 / 被中止. 界面在 ask-panel.tsx.
 *
 * 整条链路每一跳都是流式的, 任何一跳把数据攒起来, 用户看到的就不再是 "逐字出现":
 *   浏览器 fetch ──► Next.js route handler ──► FastAPI ──► LLM 服务商
 *        ◄── SSE ──────── 原样转发 ◄──────── SSE ◄──────── 流式 token
 *
 * 错误分两种时机:
 *   流开始之前 - 普通 JSON + 错误状态码 (404 / 409 / 503 ...)
 *   流开始之后 - 状态码已经是 200, 只能是流里的 error 事件; data 和普通错误响应里的 error 字段同一个形状
 */

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { type ErrorBody, ErrorCode, errorMessage, toErrorBody } from "@/lib/api/errors";
import { readSse } from "@/lib/sse";
import { routes } from "@/lib/routes";

type AskPhase = "idle" | "streaming" | "done" | "error";

// 页面上的数据过期了 (比如在另一个标签页删光了文档): 后端拦下后刷新页面,
// 提问框跟着变成不可用, 下面的说明文字会解释原因 - 这里不再另外显示一遍
const STALE_PAGE_CODES: ReadonlySet<ErrorCode> = new Set([ErrorCode.KB_HAS_NO_DOCUMENTS, ErrorCode.KB_NOT_READY]);

// 用户自己能在设置页解决的错误: 免费额度用完了, 自己的 key 被拒了. 错误信息旁边给一个去设置页的链接
const SETTINGS_CODES: ReadonlySet<ErrorCode> = new Set([ErrorCode.FREE_TURNS_EXHAUSTED, ErrorCode.USER_LLM_REJECTED]);

// done 事件里的 stop_reason: 除了正常结束, 另外两种要告诉用户
const STOP_NOTES: Record<string, string> = {
  max_tokens: "The answer hit the length limit and was cut off.",
  refusal: "The model declined to answer this question.",
};

export function useAskStream(kbId: string) {
  const router = useRouter();
  const [answer, setAnswer] = useState("");
  const [phase, setPhase] = useState<AskPhase>("idle");
  const [message, setMessage] = useState<string | null>(null);
  const [fixInSettings, setFixInSettings] = useState(false);
  const controllerRef = useRef<AbortController | null>(null);

  // 离开页面时中断请求: fetch 断开 → Next.js → FastAPI → LLM 服务商依次停下, 不再计费
  useEffect(() => () => controllerRef.current?.abort(), []);

  function finish(nextPhase: AskPhase, note: string | null, settings = false) {
    setMessage(note);
    setPhase(nextPhase);
    setFixInSettings(settings);
  }

  function fail(error: ErrorBody) {
    if (STALE_PAGE_CODES.has(error.code)) {
      finish("idle", null);
      router.refresh();
    } else {
      finish("error", errorMessage(error), SETTINGS_CODES.has(error.code));
    }
  }

  async function ask(question: string) {
    const controller = new AbortController();
    controllerRef.current = controller;
    setAnswer("");
    finish("streaming", null);

    try {
      const res = await fetch(routes.api.ask(kbId), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question }),
        signal: controller.signal,
      });
      if (!res.ok || !res.body) return fail(toErrorBody(await res.json().catch(() => null), res.status));

      for await (const { event, data } of readSse(res.body)) {
        const payload = JSON.parse(data) as { text?: string; stop_reason?: string };
        if (event === "delta") setAnswer((prev) => prev + (payload.text ?? ""));
        else if (event === "done") return finish("done", STOP_NOTES[payload.stop_reason ?? ""] ?? null);
        else if (event === "error") return fail(toErrorBody(payload, res.status));
      }
      // 流结束了却没收到 done/error: 连接中途断了
      finish("error", "The connection dropped before the answer finished.");
    } catch {
      // 被中止: 用户点了 Stop, 显示 "Stopped."
      if (controller.signal.aborted) {
        if (controllerRef.current === controller) finish("done", "Stopped.");
      }
      // fetch 本身失败: 断网, 服务器没启动. 浏览器给的 "Failed to fetch" 对用户没有意义
      else finish("error", "Couldn't reach the server. Check your connection and try again.");
    } finally {
      if (controllerRef.current === controller) controllerRef.current = null;
    }
  }

  return { answer, phase, message, fixInSettings, ask, stop: () => controllerRef.current?.abort() };
}
