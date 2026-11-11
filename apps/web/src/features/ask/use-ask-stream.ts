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
import type { AnswerSource } from "@/lib/api/client";
import { createStreamPace } from "./stream-pace";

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

type EventPayload = { text?: string; stop_reason?: string; items?: AnswerSource[] };

// 一个事件的 data 是 JSON. 解析失败 (被截断, 代理改坏了) 是服务端的问题, 和 "连不上服务器" 分开报
function parseEvent(data: string): EventPayload | null {
  try {
    return JSON.parse(data) as EventPayload;
  } catch {
    return null;
  }
}

export function useAskStream(kbId: string) {
  const router = useRouter();
  const [answer, setAnswer] = useState("");
  // 这次回答能引用的来源: 流的第一个事件 (sources). 回答里的 [n] 对应其中的 n
  const [sources, setSources] = useState<AnswerSource[]>([]);
  const [phase, setPhase] = useState<AskPhase>("idle");
  const [message, setMessage] = useState<string | null>(null);
  const [fixInSettings, setFixInSettings] = useState(false);
  const controllerRef = useRef<AbortController | null>(null);

  // 离开页面时中断请求: fetch 断开 → Next.js → FastAPI → LLM 服务商依次停下, 不再计费.
  // 先把 ref 清掉: 这次中断不算用户点的 Stop, 不要再显示 "Stopped." 和刷新 (已经在别的页面了)
  useEffect(
    () => () => {
      const controller = controllerRef.current;
      controllerRef.current = null;
      controller?.abort();
    },
    [],
  );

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

  // 回答结束 (写完或被停止): 刷新页面上服务端算的数据 - 提问框 ⓘ 里的免费额度少了一次.
  // router.refresh 只重新渲染 Server Components, 这里的回答状态 (useState) 原样保留
  function settle(note: string | null) {
    finish("done", note);
    router.refresh();
  }

  async function ask(question: string) {
    // 上一次还在生成 (正常情况下按钮是 Stop, 发不出新的; 这里兜底): 先中断它, 两条流不会同时往 answer 里写
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setAnswer("");
    setSources([]);
    finish("streaming", null);
    const pace = createStreamPace(); // 开发环境: 结束时在控制台打出收字的节奏 (见 stream-pace.ts)

    try {
      const res = await fetch(routes.api.ask(kbId), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question }),
        signal: controller.signal,
      });
      if (!res.ok || !res.body) return fail(toErrorBody(await res.json().catch(() => null), res.status));

      for await (const { event, data } of readSse(res.body)) {
        const payload = parseEvent(data);
        if (!payload) {
          controller.abort(); // 后面的也不可信了: 断开, 上游跟着停下
          return finish("error", "The server sent a response we couldn't read. Try asking again.");
        }
        if (event === "sources") setSources(payload.items ?? []);
        else if (event === "delta") {
          pace?.delta(payload.text ?? "");
          setAnswer((prev) => prev + (payload.text ?? ""));
        }
        else if (event === "done") return settle(STOP_NOTES[payload.stop_reason ?? ""] ?? null);
        else if (event === "error") return fail(toErrorBody(payload, res.status));
      }
      // 流结束了却没收到 done/error: 连接中途断了
      finish("error", "The connection dropped before the answer finished.");
    } catch {
      // 被中止: 用户点了 Stop, 显示 "Stopped." (被新的提问顶掉的那次不用管, 新的已经接手了)
      if (controller.signal.aborted) {
        if (controllerRef.current === controller) settle("Stopped.");
      }
      // fetch 本身失败: 断网, 服务器没启动. 浏览器给的 "Failed to fetch" 对用户没有意义
      else finish("error", "Couldn't reach the server. Check your connection and try again.");
    } finally {
      pace?.report();
      if (controllerRef.current === controller) controllerRef.current = null;
    }
  }

  return { answer, sources, phase, message, fixInSettings, ask, stop: () => controllerRef.current?.abort() };
}
