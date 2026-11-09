/**
 * 一问一答的样子: 问题是右侧的淡紫色气泡, 回答是左侧的浅灰气泡 (bg-bubble, 前面是 Folio 小头像).
 * 两边都是气泡, 白色面板上才有 "一来一回" 的轮廓, 不会空荡荡的.
 * 主区域 (当前这一问) 和历史抽屉 (以前问过的) 用同一个组件, 长得一模一样.
 *
 * footer: 气泡下面的一行, 和气泡左对齐 - 引用的来源文档, 时间, "回答没写完" 之类的说明.
 */

import { FolioMark } from "@/components/illustrations/scenes";
import { Markdown } from "@/components/markdown/markdown";

export function Exchange({
  question,
  footer,
  children,
}: {
  question: string;
  footer?: React.ReactNode;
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
export function AnswerText({ text, streaming = false }: { text: string; streaming?: boolean }) {
  return (
    <div className={`min-w-0 space-y-3 text-[15px] leading-7 text-ink ${streaming ? "answer-caret" : ""}`}>
      <Markdown text={text} />
    </div>
  );
}
