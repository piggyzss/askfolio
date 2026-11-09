"use client";

/**
 * 问答面板: 链路 B 在页面上的入口. 只管界面, 请求和流的状态机在 use-ask-stream.ts.
 *
 * 从上到下: (标题栏: Ask + History) → 提问框 → 还没问时是建议问题和开场白, 问了之后是当前这一问一答.
 * 提问框放在最上面: 不管回答多长, 第一屏都能看到它. 主区域只放当前这一问, 以前的在 History 抽屉里 -
 * 这不是聊天产品, 每次提问是独立的, 不需要一直往下堆.
 *
 * 和 AutoRefresh 的轮询对比: 轮询是 "我隔一会儿问一次", 适合几秒到几十秒的后台任务;
 * SSE 是 "服务端有了就推", 适合字一个个往外冒的场景. 轮询做不出打字机效果.
 */

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { textLinkClasses } from "@/components/ui/button";
import { panelClasses } from "@/components/ui/card";
import { AskArt } from "@/components/illustrations/scenes";
import { Chip } from "@/components/ui/chip";
import { ArrowUpIcon } from "@/components/ui/icons";
import { InfoTip } from "@/components/ui/info-tip";
import { PanelHeader } from "@/components/ui/panel-header";
import { CopyButton } from "@/components/ui/copy-button";
import { TypingDots } from "@/components/ui/typing-dots";
import type { DocumentSummary } from "@/types/documents";
import { routes } from "@/lib/routes";
import { AnswerText, Exchange } from "./exchange";
import { HistoryDrawer } from "./history-drawer";
import { useAskStream } from "./use-ask-stream";
import { useTypewriter } from "./use-typewriter";

// 没有可用文档时为什么不能问 (页面已经拿到了文档统计, 不用等用户问了才报错).
// 和后端 KB_HAS_NO_DOCUMENTS / KB_NOT_READY 是同一个判断
type Blocker = "empty" | "indexing" | "failed";

function blockerOf({ total, ready, inFlight }: DocumentSummary): Blocker | null {
  if (ready > 0) return null;
  if (total === 0) return "empty";
  return inFlight ? "indexing" : "failed";
}

// 每种情况: 输入框里的占位文字 + 输入框下方的说明
const BLOCKERS: Record<Blocker, { placeholder: string; note: React.ReactNode }> = {
  empty: {
    placeholder: "Upload a document to start asking…",
    note: (
      <>
        This knowledge base has no documents yet. <span className="text-ink">Upload one</span> to start asking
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
        None of your documents could be processed. <span className="text-ink">Retry or replace them</span> in the
        documents list.
      </>
    ),
  },
};

const ROUND_BUTTON = "ml-auto grid size-9 place-items-center rounded-full transition focus-ring";

const READY = {
  placeholder: "Ask anything about this knowledge base…",
  note: <>Retrieval isn&apos;t connected yet, so answers don&apos;t use your documents.</>,
};

export function AskPanel({
  kbId,
  kbName,
  documents,
  history,
  quota,
  headerExtra,
  className = "",
}: {
  kbId: string;
  kbName: string;
  documents: DocumentSummary;
  /** 显示标题栏和 History 按钮 (工作区布局; 历史只有主人能看) */
  history?: boolean;
  /** 提问框左下角 ⓘ 里的额度说明 (见 quota.ts) */
  quota?: string;
  /** 标题栏右边的其他东西 (窄屏的文档入口) */
  headerExtra?: React.ReactNode;
  className?: string;
}) {
  const blocker = blockerOf(documents);
  const copy = blocker ? BLOCKERS[blocker] : READY;
  const { answer, phase, message, fixInSettings, ask, stop } = useAskStream(kbId);
  const streaming = phase === "streaming";
  const [question, setQuestion] = useState("");
  // 当前这一问: 发出去之后清空输入框, 问题显示在下面的对话里 (右侧的气泡)
  const [asked, setAsked] = useState<string | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // 输入框随内容长高: 先清掉高度, 再按内容的实际高度设回去; 超过 CSS 的 max-h 后改为内部滚动.
  // 用 useLayoutEffect 而不是 useEffect: 在浏览器绘制之前改好高度, 不会闪一下
  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [question]);

  function onKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    // Enter 发送, Shift+Enter 换行.
    // isComposing: 用中文输入法时, 按 Enter 是在 "确认候选词", 这时绝不能把问题发出去
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      e.currentTarget.form?.requestSubmit();
    }
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const q = question.trim();
    if (q && !blocker && !streaming) {
      followRef.current = true;
      setAsked(q);
      setQuestion("");
      ask(q);
    }
  }

  // 点建议问题: 填进输入框并聚焦, 用户可以改一改再发
  function pick(text: string) {
    setQuestion(text);
    inputRef.current?.focus();
  }

  const hasResult = Boolean(asked && (answer || streaming || message));
  // 屏幕上露出来的回答: 收到的字匀速吐出来 (use-typewriter.ts). 流结束了字可能还没吐完, 吐完才算 "写完了"
  const shown = useTypewriter(answer);
  const typing = streaming || shown.length < answer.length;
  // 发出去了, 第一个字还没到: 模型在 "思考"
  const thinking = streaming && !shown;
  const note = message && (
    <p className={`text-sm ${phase === "error" ? "text-danger" : "text-graphite"}`}>
      {message}
      {fixInSettings && (
        <>
          {" "}
          <Link href={routes.settings} className={textLinkClasses}>
            Open Settings
          </Link>
        </>
      )}
    </p>
  );

  // 宽屏下面板高度固定, 回答在面板里滚动. 生成时如果用户停在底部, 就跟着新出的字往下滚;
  // 用户自己往上翻了 (离底部超过 80px), 就不打扰他.
  // "在不在底部" 要在用户滚动时记下来: 等新的字渲染出来再判断就晚了 - 内容已经变长, 永远像是 "不在底部"
  const bodyRef = useRef<HTMLDivElement>(null);
  const followRef = useRef(true);
  function onBodyScroll(e: React.UIEvent<HTMLDivElement>) {
    const el = e.currentTarget;
    followRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  }
  // 不看 streaming: 最后一段字和 done 事件常在同一次渲染里到达, 那时 streaming 已经是 false, 最后一段就跟不上了.
  // 改由 followRef 决定: 提问时打开, 用户往上翻时关掉
  useEffect(() => {
    const el = bodyRef.current;
    if (el && followRef.current) el.scrollTop = el.scrollHeight;
  }, [shown]);

  return (
    <div className={`${panelClasses} flex flex-col overflow-hidden ${className}`}>
      {history && (
        <PanelHeader
          title="Ask"
          aside={
            <span className="flex items-center gap-1.5">
              <HistoryDrawer kbId={kbId} />
              {headerExtra}
            </span>
          }
        />
      )}

      <div className="p-3 md:p-4">
        {/* 点外框任意位置都聚焦到输入区 */}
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
            className="block max-h-52 w-full resize-none bg-transparent px-5 pt-4 text-base leading-relaxed text-ink outline-none placeholder:text-graphite/60"
          />
          <div className="flex items-center justify-between gap-3 py-2.5 pr-2.5 pl-5">
            {/* 左下角: 快捷键提示 (手机上没有键盘, 隐藏) + ⓘ: 这次提问用谁的模型, 免费额度还剩多少 */}
            <span className="flex min-w-0 items-center gap-1">
              <span className="hidden truncate font-mono text-xs text-graphite/80 sm:inline">
                Enter to send · Shift + Enter for new line
              </span>
              {quota && <InfoTip label="Free answers and model">{quota}</InfoTip>}
            </span>
            {streaming ? (
              <button
                type="button"
                onClick={stop}
                aria-label="Stop generating"
                className={`${ROUND_BUTTON} bg-brand/12 text-brand hover:bg-brand/20`}
              >
                {/* 生成中: 淡紫底 + 品牌色小方块, 比实心黑按钮轻, 不抢正在出字的回答 */}
                <span className="size-2.5 rounded-[3px] bg-current" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={!question.trim() || blocker !== null}
                aria-label="Send question"
                className={`${ROUND_BUTTON} bg-brand text-on-fill hover:bg-brand/85 disabled:bg-line disabled:text-graphite/60`}
              >
                <ArrowUpIcon />
              </button>
            )}
          </div>
        </form>

        {/* 还没问: 建议问题紧跟在提问框下面, 点一下填进去 */}
        {!hasResult && !blocker && (
          <div className="mt-3 flex flex-wrap gap-2 px-1">
            {SUGGESTIONS.map((text) => (
              <Chip key={text} mono={false} onClick={() => pick(text)}>
                {text}
              </Chip>
            ))}
          </div>
        )}
      </div>

      <div
        ref={bodyRef}
        onScroll={onBodyScroll}
        className="min-h-0 flex-1 overflow-y-auto px-5 pt-2 pb-6 md:px-6"
        aria-live="polite"
      >
        {hasResult && asked ? (
          // 气泡下面: 写完之后是 Copy + 说明 (出错, 被停止, 被截断); 还没有一个字时说明直接放在气泡里
          <Exchange
            question={asked}
            footer={
              shown &&
              !typing && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <CopyButton text={answer} subtle />
                  {note}
                </div>
              )
            }
          >
            {shown ? (
              <AnswerText text={shown} streaming={typing} />
            ) : thinking ? (
              <p className="flex items-end text-sm text-graphite">
                Thinking
                {/* 三个小点依次跳起, 大小和文字里的句点差不多, 贴着文字基线 */}
                <span className="mb-[5px] ml-0.5 flex gap-[3px]">
                  <TypingDots className="size-[3px] bg-graphite" />
                </span>
              </p>
            ) : (
              note
            )}
          </Exchange>
        ) : (
          <Intro kbName={kbName} blocked={blocker !== null} note={copy.note} />
        )}
      </div>
    </div>
  );
}

const SUGGESTIONS = ["Summarize these documents", "What topics are covered?", "Where should I start reading?"];

// 还没提问时下面的空白处: 插画 + 一句话 + 说明 (不能问的时候说明原因)
function Intro({ kbName, blocked, note }: { kbName: string; blocked: boolean; note: React.ReactNode }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center py-8 text-center">
      <AskArt className="w-32" />
      <p className="mt-4 text-base font-medium text-ink">
        {blocked ? "Nothing to answer from yet" : <>Answers about {kbName} show up here</>}
      </p>
      <p className="mt-1 text-sm leading-relaxed text-graphite">{note}</p>
    </div>
  );
}
