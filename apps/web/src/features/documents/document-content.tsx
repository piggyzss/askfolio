"use client";

/**
 * 文档抽屉里的正文. Markdown 文档有两种看法, 在顶栏左边切换:
 *   Preview 渲染后的样子 (和回答同一个渲染器, 文档用 "document" 尺寸: 标题更大, 像一篇文章). 默认
 *   Source  原始文本 - 正是会被切分, 检索的内容, 想核对 "到底索引了什么" 时看它
 * 纯文本文档没有切换, 只显示原文.
 *
 * highlight: 从回答的引用点过来时, 原文里被引用的那一段 (字符区间, 和后端的 char_start / char_end 一致).
 * 这时直接打开 Source (渲染后的 Preview 里找不回字符位置), 把这一段标亮并滚到它的开头.
 */

import { useEffect, useRef, useState } from "react";
import { Markdown } from "@/components/markdown/markdown";
import { CopyButton } from "@/components/ui/copy-button";
import { Segmented } from "@/components/ui/segmented";

type View = "preview" | "source";
export type Range = { from: number; to: number };

export function DocumentContent({
  text,
  markdown,
  highlight,
  footer,
}: {
  text: string;
  markdown: boolean;
  highlight?: Range;
  /** 内容下面的一行说明 (比如 "只显示了前面一部分") */
  footer?: React.ReactNode;
}) {
  // 区间不合法 (比如原文太长只显示了前面一部分, 区间在被截掉的地方) 就不高亮
  const range = highlight && highlight.from >= 0 && highlight.from < highlight.to && highlight.to <= text.length ? highlight : undefined;
  const [view, setView] = useState<View>(markdown && !range ? "preview" : "source");
  const markRef = useRef<HTMLElement>(null);

  // 打开时滚到高亮那段的开头 (段落可能很长, 滚到中间会错过开头).
  // 上方留出吸顶的 Preview / Source 栏的高度 (mark 上的 scroll-mt), 开头不会被它挡住
  useEffect(() => {
    markRef.current?.scrollIntoView({ block: "start" });
  }, []);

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
          {range ? (
            <>
              {text.slice(0, range.from)}
              <mark ref={markRef} className="scroll-mt-16 rounded-sm bg-brand/15 text-ink ring-2 ring-brand/15">
                {text.slice(range.from, range.to)}
              </mark>
              {text.slice(range.to)}
            </>
          ) : (
            text
          )}
        </pre>
      )}
      {footer}
    </>
  );
}
