"use client";

/**
 * 问答面板：链路 B 在页面上的入口。只管界面，请求和流的状态机在 use-ask-stream.ts。
 *
 * 和 AutoRefresh 的轮询对比：轮询是「我隔一会儿问一次」，适合几秒到几十秒的后台任务；
 * SSE 是「服务端有了就推」，适合字一个个往外冒的场景。轮询做不出打字机效果。
 */

import { useLayoutEffect, useRef, useState } from "react";
import { panelClasses } from "@/components/ui/card";
import { ArrowUpIcon } from "@/components/ui/icons";
import type { DocumentSummary } from "@/types/documents";
import { useAskStream } from "./use-ask-stream";

// 没有可用文档时为什么不能问（页面已经拿到了文档统计，不用等用户问了才报错）。
// 和后端 KB_HAS_NO_DOCUMENTS / KB_NOT_READY 是同一个判断
type Blocker = "empty" | "indexing" | "failed";

function blockerOf({ total, ready, inFlight }: DocumentSummary): Blocker | null {
  if (ready > 0) return null;
  if (total === 0) return "empty";
  return inFlight ? "indexing" : "failed";
}

// 每种情况：输入框里的占位文字 + 输入框下方的说明
const BLOCKERS: Record<Blocker, { placeholder: string; note: React.ReactNode }> = {
  empty: {
    placeholder: "Upload a document to start asking…",
    note: (
      <>
        This knowledge base has no documents yet. <span className="text-ink">Upload one below</span> to start asking
        questions.
      </>
    ),
  },
  indexing: {
    placeholder: "Waiting for your documents to finish processing…",
    note: (
      <>
        Your documents are <span className="text-ink">still being processed</span>. You can ask once one is ready.
      </>
    ),
  },
  failed: {
    placeholder: "No documents are ready to answer from…",
    note: (
      <>
        None of your documents could be processed. <span className="text-ink">Retry or replace them below</span>.
      </>
    ),
  },
};

// 输入框右下角的圆形按钮：发送（品牌蓝）和停止（墨色）只差颜色
const ROUND_BUTTON = "ml-auto grid size-8 place-items-center rounded-full text-white transition focus-ring";

const READY = {
  placeholder: "Ask anything about this knowledge base…",
  note: <>Retrieval isn&apos;t connected yet, so answers don&apos;t use your documents.</>,
};

export function AskPanel({
  kbId,
  documents,
  className = "",
}: {
  kbId: string;
  documents: DocumentSummary;
  className?: string;
}) {
  const blocker = blockerOf(documents);
  const copy = blocker ? BLOCKERS[blocker] : READY;
  const { answer, phase, message, ask, stop } = useAskStream(kbId);
  const streaming = phase === "streaming";
  const [question, setQuestion] = useState("");
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // 输入框随内容长高：先清掉高度，再按内容的实际高度设回去；超过 CSS 的 max-h 后改为内部滚动。
  // 用 useLayoutEffect 而不是 useEffect：在浏览器绘制之前改好高度，不会闪一下
  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [question]);

  function onKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    // Enter 发送，Shift+Enter 换行。
    // isComposing：用中文输入法时，按 Enter 是在「确认候选词」，这时绝不能把问题发出去
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      e.currentTarget.form?.requestSubmit();
    }
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const q = question.trim();
    if (q && !blocker && !streaming) ask(q);
  }

  return (
    <div className={className}>
      {/* 聊天输入框（composer）：上面是会长高的多行输入区，下面一行工具栏，右下角是圆形发送 / 停止按钮。
          点外框任意位置都聚焦到输入区；聚焦时整个外框高亮，而不是只亮输入区 */}
      <form
        onSubmit={onSubmit}
        onClick={() => inputRef.current?.focus()}
        className={`rounded-2xl border border-line-strong bg-surface shadow-composer transition-[border-color,box-shadow] duration-200 ${
          blocker ? "cursor-default" : "cursor-text hover:border-graphite/40 focus-within:border-brand/50 focus-within:shadow-composer-focus"
        }`}
      >
        <textarea
          ref={inputRef}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={onKeyDown}
          rows={1}
          disabled={blocker !== null}
          placeholder={copy.placeholder}
          maxLength={2000}
          aria-label="Question"
          className="block max-h-52 w-full resize-none bg-transparent px-4 pt-3.5 text-base leading-relaxed text-ink outline-none placeholder:text-graphite/60"
        />
        <div className="flex items-center justify-between gap-3 py-2.5 pr-2.5 pl-4">
          <span className="hidden font-mono text-xs text-graphite/80 sm:inline">
            Enter to send · Shift + Enter for new line
          </span>
          {streaming ? (
            <button
              type="button"
              onClick={stop}
              aria-label="Stop generating"
              className={`${ROUND_BUTTON} bg-ink hover:bg-ink/85`}
            >
              <span className="size-2.5 rounded-[2px] bg-current" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={!question.trim() || blocker !== null}
              aria-label="Send question"
              className={`${ROUND_BUTTON} bg-brand hover:bg-brand-deep disabled:bg-line disabled:text-graphite/60`}
            >
              <ArrowUpIcon />
            </button>
          )}
        </div>
      </form>
      <p className="mt-2.5 text-sm text-graphite">{copy.note}</p>

      {(answer || streaming || message) && (
        <div className={`mt-4 ${panelClasses} p-5 md:p-6`} aria-live="polite">
          {answer ? (
            <p className="text-base leading-relaxed whitespace-pre-wrap text-ink">
              {answer}
              {streaming && <span className="ml-0.5 inline-block h-4 w-px animate-pulse bg-brand align-middle" />}
            </p>
          ) : (
            streaming && <p className="text-sm text-graphite">Thinking…</p>
          )}
          {message && (
            <p className={`text-sm ${answer ? "mt-3" : ""} ${phase === "error" ? "text-danger" : "text-graphite"}`}>
              {message}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
