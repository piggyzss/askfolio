"use client";

/**
 * 问答面板: 链路 B 在页面上的入口. 只管界面, 请求和流的状态机在 use-ask-stream.ts,
 * 提问框在 composer.tsx, 能不能问 (以及对应的文案) 在 blockers.tsx.
 *
 * 从上到下: (标题栏: Ask + History) → 提问框 → 还没问时是建议问题和开场白, 问了之后是当前这一问一答.
 * 提问框放在最上面: 不管回答多长, 第一屏都能看到它. 主区域只放当前这一问, 以前的在 History 抽屉里 -
 * 这不是聊天产品, 每次提问是独立的, 不需要一直往下堆.
 *
 * 和 AutoRefresh 的轮询对比: 轮询是 "我隔一会儿问一次", 适合几秒到几十秒的后台任务;
 * SSE 是 "服务端有了就推", 适合字一个个往外冒的场景. 轮询做不出打字机效果.
 */

import Link from "next/link";
import { useRef, useState } from "react";
import { textLinkClasses } from "@/components/ui/button";
import { AskArt } from "@/components/illustrations/scenes";
import { Chip } from "@/components/ui/chip";
import { PanelHeader } from "@/components/ui/panel-header";
import { CopyButton } from "@/components/ui/copy-button";
import { TypingDots } from "@/components/ui/typing-dots";
import type { DocumentSummary } from "@/types/documents";
import { routes } from "@/lib/routes";
import { askCopy } from "./blockers";
import { CitedSources } from "./citations";
import { Composer } from "./composer";
import { AnswerText, Exchange } from "./exchange";
import { HistoryDrawer } from "./history-drawer";
import { useAskStream } from "./use-ask-stream";
import { useFollowScroll } from "./use-follow-scroll";
import { useTypewriter } from "./use-typewriter";

export function AskPanel({
  kbId,
  kbName,
  documents,
  quota,
  headerLeading,
  headerExtra,
  className = "",
}: {
  kbId: string;
  kbName: string;
  documents: DocumentSummary;
  /** 提问框左下角 ⓘ 里的额度说明 (见 quota.ts) */
  quota?: string;
  /** 标题 Ask 左边的东西 (宽屏的文档侧栏开关) */
  headerLeading?: React.ReactNode;
  /** 标题栏右边的其他东西 (窄屏的文档入口) */
  headerExtra?: React.ReactNode;
  className?: string;
}) {
  const copy = askCopy(documents);
  const { answer, sources, phase, message, fixInSettings, ask, stop } = useAskStream(kbId);
  const streaming = phase === "streaming";
  const [question, setQuestion] = useState("");
  // 当前这一问: 发出去之后清空输入框, 问题显示在下面的对话里 (右侧的气泡)
  const [asked, setAsked] = useState<string | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // 屏幕上露出来的回答: 收到的字匀速吐出来 (use-typewriter.ts). 流结束了字可能还没吐完, 吐完才算 "写完了"
  const shown = useTypewriter(answer, !streaming);
  const typing = streaming || shown.length < answer.length;
  // 发出去了, 第一个字还没到: 模型在 "思考"
  const thinking = streaming && !shown;
  const body = useFollowScroll<HTMLDivElement>(shown);

  function submit(q: string) {
    body.follow();
    setAsked(q);
    setQuestion("");
    ask(q);
  }

  // 点建议问题: 填进输入框并聚焦, 用户可以改一改再发
  function pick(text: string) {
    setQuestion(text);
    inputRef.current?.focus();
  }

  const hasResult = Boolean(asked && (answer || streaming || message));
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
  // 给屏幕阅读器的状态: 只播报 "状态变了" (写完了, 出错了, 被停止了), 不逐字播报正在出字的回答
  const status =
    phase === "error" ? message : phase === "done" && !typing ? (message ?? "Answer ready.") : null;

  return (
    // 不画自己的卡片外框: 和文档侧栏合在同一块卡片里 (knowledge-base/kb-workspace.tsx)
    // data-thinking: 发出问题, 第一个字还没到. 知识库工作区据此让标题带的光晕流动起来 (纯 CSS 的 :has, 见 kb-workspace.tsx)
    <div data-thinking={thinking || undefined} className={`flex flex-col ${className}`}>
      <PanelHeader
        leading={headerLeading}
        title="Ask"
        aside={
          // History 和 Documents 两个按钮 (compact 尺寸) 紧挨着就是一组; -mr-2: 最右边按钮的文字对齐标题栏的右边距,
          // 整组往右靠, 和左边的 Ask 拉开距离
          <span className="-mr-2 flex items-center">
            {/* 问答面板只在主人的工作区出现, 历史也只给主人看 */}
            <HistoryDrawer kbId={kbId} kbName={kbName} />
            {headerExtra}
          </span>
        }
      />

      <div className="p-3 md:p-4">
        <Composer
          value={question}
          onChange={setQuestion}
          onSubmit={submit}
          onStop={stop}
          streaming={streaming}
          disabled={copy.blocked}
          placeholder={copy.placeholder}
          quota={quota}
          inputRef={inputRef}
        />

        {/* 还没问: 建议问题紧跟在提问框下面, 点一下填进去 */}
        {!hasResult && !copy.blocked && (
          <div className="mt-3 flex flex-wrap gap-2 px-1">
            {SUGGESTIONS.map((text) => (
              <Chip key={text} mono={false} onClick={() => pick(text)}>
                {text}
              </Chip>
            ))}
          </div>
        )}
      </div>

      <p role="status" className="sr-only">
        {status}
      </p>
      {/* aria-busy: 回答还在出字, 屏幕阅读器先别读这一块; 写完了由上面的 status 告诉它 */}
      <div ref={body.ref} aria-busy={typing} className="flex-1 px-5 pt-2 pb-6 md:px-6">
        {hasResult && asked ? (
          // 气泡下面: 写完之后是 Copy + 说明 (出错, 被停止, 被截断); 还没有一个字时说明直接放在气泡里
          <Exchange
            question={asked}
            footer={
              shown &&
              !typing && (
                <div className="space-y-2.5">
                  {/* 回答里引用到的文档, 点了在文档抽屉里打开原文并高亮那一段 */}
                  <CitedSources text={answer} sources={sources} kbId={kbId} />
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <CopyButton text={answer} subtle />
                    {note}
                  </div>
                </div>
              )
            }
          >
            {shown ? (
              <AnswerText text={shown} streaming={typing} sources={sources} kbId={kbId} />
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
          <Intro kbName={kbName} blocked={copy.blocked} note={copy.note} />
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
