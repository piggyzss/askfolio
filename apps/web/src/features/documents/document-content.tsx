"use client";

/**
 * 文档抽屉里的正文. Markdown 文档有两种看法, 在顶栏左边切换:
 *   Preview 渲染后的样子 (和回答同一个渲染器, 文档用 "document" 尺寸: 标题更大, 像一篇文章). 默认
 *   Source  原始文本 - 正是会被切分, 检索的内容, 想核对 "到底索引了什么" 时看它
 * 纯文本文档没有切换, 只显示原文.
 */

import { useState } from "react";
import { Markdown } from "@/components/markdown/markdown";
import { CopyButton } from "@/components/ui/copy-button";
import { Segmented } from "@/components/ui/segmented";

type View = "preview" | "source";

export function DocumentContent({
  text,
  markdown,
  footer,
}: {
  text: string;
  markdown: boolean;
  /** 内容下面的一行说明 (比如 "只显示了前面一部分") */
  footer?: React.ReactNode;
}) {
  const [view, setView] = useState<View>(markdown ? "preview" : "source");

  return (
    <>
      <div className="sticky top-0 z-10 flex min-h-11 items-center justify-between gap-3 border-b border-line bg-canvas py-1.5 pr-1.5 pl-3 md:pl-4">
        {markdown ? (
          <Segmented
            label="View"
            size="xs"
            options={[
              { value: "preview", label: "Preview" },
              { value: "source", label: "Source" },
            ]}
            value={view}
            onChange={setView}
          />
        ) : (
          <span className="pl-1 font-mono text-xs text-graphite">Content</span>
        )}
        <CopyButton text={text} />
      </div>
      {view === "preview" ? (
        <div className="min-w-0 space-y-4 px-5 py-6 text-[15px] leading-7 text-ink md:px-8">
          <Markdown text={text} variant="document" />
        </div>
      ) : (
        <pre className="overflow-x-auto px-5 py-5 font-mono text-sm leading-6 break-words whitespace-pre-wrap text-ink md:px-6">
          {text}
        </pre>
      )}
      {footer}
    </>
  );
}
