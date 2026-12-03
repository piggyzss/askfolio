"use client";

/**
 * 一段对话的状态: 一次提问的状态机 (发请求 → 读 SSE 流 → 结束 / 出错 / 被中止),
 * 加上这段对话的轮次 (当前这一问 asked, 之前已经答完的 earlier). 界面在 ask-panel.tsx, 它只管画和输入框.
 *
 * 整条链路每一跳都是流式的, 任何一跳把数据攒起来, 用户看到的就不再是 "逐字出现":
 *   浏览器 fetch ──► Next.js route handler ──► FastAPI ──► LLM 服务商
 *        ◄── SSE ──────── 原样转发 ◄──────── SSE ◄──────── 流式 token
 *
 * 多轮对话: 一段对话用同一个会话 id (conversationId), 追问时后端取出前几轮, 先把追问改写成独立的问题再检索
 * (后端 app/modules/ask/services/conversation.py). 「新对话」换一个新的 id.
 *
 * 错误分两种时机:
 *   流开始之前 - 普通 JSON + 错误状态码 (404 / 409 / 503 ...)
 *   流开始之后 - 状态码已经是 200, 只能是流里的 error 事件; data 和普通错误响应里的 error 字段同一个形状
 *
 * 模型那边人多 (后端全局闸门满了, 503 带 retry_after): 流开始之前的这种错误, 等几秒自动重试一次
 * (@askfolio/core 的 autoRetryDelay), 用户看到的只是多转了几秒; 还是满的才显示「稍后再试」.
 */

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { type ErrorBody, ErrorCode, autoRetryDelay, limitNotice, limitOf, toErrorBody } from "@askfolio/core/api";
import { useStarsDialog } from "@/components/stars/stars-dialog";
import { useFeatures } from "@/components/layout/features-provider";
import { type AskStep, readAskEvent, stopNote } from "@askfolio/core/sse";
import { readSse } from "@/lib/sse";
import { routes } from "@/lib/routes";
import type { AnswerSource } from "@/lib/api/client";
import { useT } from "@/components/layout/locale-provider";
import { createStreamPace } from "../utils/stream-pace";

type AskPhase = "idle" | "streaming" | "done" | "error";

/** 这段对话里已经答完的一轮 */
export type Turn = { question: string; answer: string; sources: AnswerSource[] };

// 页面上的数据过期了 (比如在另一个标签页删光了文档): 后端拦下后刷新页面,
// 提问框跟着变成不可用, 下面的说明文字会解释原因 - 这里不再另外显示一遍
const STALE_PAGE_CODES: ReadonlySet<ErrorCode> = new Set([ErrorCode.KB_HAS_NO_DOCUMENTS, ErrorCode.KB_NOT_READY]);

// 用户自己能在设置页解决的错误: 免费额度用完了, 自己的 key 被拒了. 错误信息旁边给一个去设置页的链接
const SETTINGS_CODES: ReadonlySet<ErrorCode> = new Set([ErrorCode.FREE_TURNS_EXHAUSTED, ErrorCode.USER_LLM_REJECTED]);

export function useAskStream(kbId: string) {
  const router = useRouter();
  const dict = useT();
  const t = dict.ask.stream;
  const [answer, setAnswer] = useState("");
  // 这次回答能引用的来源: 流的第一个事件 (sources). 回答里的 [n] 对应其中的 n
  const [sources, setSources] = useState<AnswerSource[]>([]);
  // 「查找过程」: 复杂问题交给智能体时, 回答之前一步一步发过来 (step 事件); 简单问题是空的
  const [steps, setSteps] = useState<AskStep[]>([]);
  // 追问被改写成的独立问题 (检索用的就是它): 回答上方显示「按 … 查找」; 没改写时为 null
  const [query, setQuery] = useState<string | null>(null);
  // 这段对话的会话 id: 打开页面时一个, 点「新对话」换一个
  const conversationRef = useRef(newConversationId());
  const [phase, setPhase] = useState<AskPhase>("idle");
  const [message, setMessage] = useState<string | null>(null);
  const [fixInSettings, setFixInSettings] = useState(false);
  // 撞了订阅能放宽的上限 (今天的免费回答), 并且后端开着「升级」: 提示后面加一个「升级 Pro」
  const [upgrade, setUpgrade] = useState(false);
  const { upgrade_offer } = useFeatures();
  const openStars = useStarsDialog();
  const controllerRef = useRef<AbortController | null>(null);
  // 当前这一问 (右侧的气泡); null = 还没问, 或者收起了
  const [asked, setAsked] = useState<string | null>(null);
  // 这段对话里已经答完的轮次 (旧的在前): 追问时把上一问一答挪进来
  const [earlier, setEarlier] = useState<Turn[]>([]);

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

  function finish(nextPhase: AskPhase, note: string | null, settings = false, offerUpgrade = false) {
    setMessage(note);
    setPhase(nextPhase);
    setFixInSettings(settings);
    setUpgrade(offerUpgrade);
  }

  function fail(error: ErrorBody) {
    if (STALE_PAGE_CODES.has(error.code)) {
      finish("idle", null);
      router.refresh();
    } else {
      // 星星不够: 打开星星弹窗 (提示照样写在回答的位置)
      const hit = limitOf(error);
      if (hit?.kind === "stars") openStars(hit.needed);
      const notice = limitNotice(error, dict, upgrade_offer);
      finish("error", notice.text, SETTINGS_CODES.has(error.code), notice.upgrade);
    }
  }

  // 回答结束 (写完或被停止): 刷新页面上服务端算的数据 - 提问框 ⓘ 里的免费额度少了一次.
  // router.refresh 只重新渲染 Server Components, 这里的回答状态 (useState) 原样保留
  function settle(note: string | null) {
    finish("done", note);
    router.refresh();
  }

  function ask(question: string) {
    // 追问: 上一问答完了 (不是出错) 就挪进「这段对话里之前的」; 重试同一问不挪
    if (asked && phase === "done" && answer && question !== asked) {
      setEarlier((prev) => [...prev, { question: asked, answer, sources }]);
    }
    setAsked(question);
    void stream(question);
  }

  async function stream(question: string, retried = false) {
    // 上一次还在生成 (正常情况下按钮是 Stop, 发不出新的; 这里兜底): 先中断它, 两条流不会同时往 answer 里写
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setAnswer("");
    setSources([]);
    setSteps([]);
    setQuery(null);
    finish("streaming", null);
    const pace = createStreamPace(); // 开发环境: 结束时在控制台打出收字的节奏 (见 stream-pace.ts)

    try {
      const res = await fetch(routes.api.ask(kbId), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question, conversationId: conversationRef.current }),
        signal: controller.signal,
      });
      if (!res.ok || !res.body) {
        const error = toErrorBody(await res.json().catch(() => null), res.status);
        const delay = retried ? null : autoRetryDelay(error);
        if (delay === null) return fail(error);
        await waitUnlessAborted(delay, controller.signal); // 等的时候点了 Stop: 抛出, 走下面的「被中止」
        return void stream(question, true);
      }

      // 每个事件读成一件事 (@askfolio/core/sse, 和手机 App 共用).
      // data 不是 JSON (被截断, 代理改坏了) 是服务端的问题, 和 "连不上服务器" 分开报
      for await (const raw of readSse(res.body)) {
        const e = readAskEvent(raw);
        if (e?.kind === "unreadable") {
          controller.abort(); // 后面的也不可信了: 断开, 上游跟着停下
          return finish("error", t.unreadable);
        }
        if (e?.kind === "step") setSteps((prev) => [...prev, e.step]);
        else if (e?.kind === "sources") {
          setSources(e.items);
          setQuery(e.query);
        }
        else if (e?.kind === "delta") {
          pace?.delta(e.text);
          setAnswer((prev) => prev + e.text);
        } else if (e?.kind === "done") return settle(stopNote(e.stopReason, t));
        else if (e?.kind === "error") return fail(toErrorBody(e.body, res.status));
      }
      // 流结束了却没收到 done/error: 连接中途断了
      finish("error", t.dropped);
    } catch {
      // 被中止: 用户点了 Stop, 显示 "Stopped." (被新的提问顶掉的那次不用管, 新的已经接手了)
      if (controller.signal.aborted) {
        if (controllerRef.current === controller) settle(t.stopped);
      }
      // fetch 本身失败: 断网, 服务器没启动. 浏览器给的 "Failed to fetch" 对用户没有意义
      else finish("error", t.unreachable);
    } finally {
      pace?.report();
      if (controllerRef.current === controller) controllerRef.current = null;
    }
  }

  // 新对话: 停下正在生成的, 换一个会话 id, 清掉这段对话的轮次.
  // 还在生成时显示 "Stopped." 也没关系, 那一问已经收起来了
  function newConversation() {
    controllerRef.current?.abort();
    conversationRef.current = newConversationId();
    setEarlier([]);
    setAsked(null);
  }

  return {
    asked,
    earlier,
    // 下面有没有对话可看 (没有时显示建议问题和开场白)
    hasResult: Boolean(asked && (answer || phase === "streaming" || message)) || earlier.length > 0,
    /** 收起当前这一问一答 (从别的标签带来了新问题时), 这段对话之前的轮次不动 */
    dismiss: () => setAsked(null),
    answer,
    sources,
    steps,
    query,
    phase,
    message,
    fixInSettings,
    upgrade,
    ask,
    newConversation,
    stop: () => controllerRef.current?.abort(),
  };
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

/** 会话 id: 32 位十六进制 (后端只认字母、数字、- 和 _, 8–64 位) */
function newConversationId(): string {
  return crypto.randomUUID().replaceAll("-", "");
}
