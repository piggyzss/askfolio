/**
 * 一问一答的样子: 问题是右侧的淡紫色气泡, 回答是左侧的浅灰气泡 (bg-bubble, 前面是 Folio 小头像).
 * 两边都是气泡, 白色面板上才有 "一来一回" 的轮廓, 不会空荡荡的.
 * 主区域 (当前这一问) 和历史抽屉 (以前问过的) 用同一个组件, 长得一模一样.
 *
 * footer: 气泡下面的一行, 和气泡左对齐 - 引用的来源文档, 时间, "回答没写完" 之类的说明.
 * steps: 气泡上面的「查找过程」(复杂问题交给智能体时才有, search-steps.tsx).
 */

import { useCallback } from "react";
import { FolioMark } from "@/components/illustrations/scenes";
import { Markdown, StreamingMarkdown } from "@/components/markdown/markdown";
import type { AnswerSource } from "@/lib/api/client";
import { CitationMark } from "./citations";

export function Exchange({
  question,
  footer,
  steps,
  children,
}: {
  question: string;
  footer?: React.ReactNode;
  steps?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="w-full">
      <div className="flex justify-end">
        <p className="max-w-[85%] rounded-2xl rounded-br-md bg-brand-wash-strong px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap text-ink">
          {question}
        </p>
      </div>
      <div className="mt-4 flex gap-3">
        <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full bg-art-lilac/25">
          <FolioMark className="w-3.5" />
        </span>
        <div className="min-w-0 flex-1">
          {steps}
          {/* 气泡宽度跟着内容走 (短回答不会拉成一整条), 最宽占满 */}
          <div className="w-fit max-w-full rounded-2xl rounded-tl-md bg-bubble px-4 py-3 md:px-5">{children}</div>
          {footer && <div className="mt-2.5 px-1">{footer}</div>}
        </div>
      </div>
    </div>
  );
}

// 回答正文: 按 Markdown 渲染 (components/markdown/markdown.tsx). 块之间 space-y-3.
// 流式时光标跟在最后一块的末尾: 用 CSS 的 ::after 加在最后一个段落 / 列表项 / 标题上 (见 globals.css 的 .answer-caret),
// 不用往 Markdown 文本里插字符 - 插进去会破坏语法 (比如插进代码块里)
// 正文里的 [n] 变成引用角标 (citations.tsx 的 CitationMark), 指向 sources 里编号为 n 的来源.
// cite 用 useCallback 记住: 打字机每一帧都重新渲染, 来源没变就是同一个函数
export function AnswerText({
  text,
  streaming = false,
  sources,
  kbId,
}: {
  text: string;
  streaming?: boolean;
  sources: AnswerSource[];
  kbId: string;
}) {
  const cite = useCallback((n: number) => <CitationMark n={n} sources={sources} kbId={kbId} />, [sources, kbId]);
  return (
    <div className={`min-w-0 space-y-3 text-[15px] leading-7 text-ink ${streaming ? "answer-caret" : ""}`}>
      {/* 还在写: 分块渲染, 写完的段落不再重新解析 (长回答不掉帧); 写完了: 整段渲染一次 */}
      {streaming ? <StreamingMarkdown text={text} cite={cite} /> : <Markdown text={text} cite={cite} />}
    </div>
  );
}
