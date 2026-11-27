"use client";

/** Markdown 查看器 (.md): Preview 是渲染后的样子 (和回答同一个渲染器, 文档用 "document" 尺寸: 标题更大, 像一篇文章). */

import { Markdown } from "@/components/markdown/markdown";
import { routes } from "@/lib/routes";
import { CitedPreview } from "./cited-preview";
import { StandaloneCard, ViewerShell } from "./shell";
import type { ViewerProps } from "./types";

export function MarkdownViewer({ docId, text, highlight, footer, standalone }: ViewerProps) {
  const preview = (
    <>
      <div className="min-w-0 space-y-4 px-5 py-6 text-[15px] leading-7 text-ink md:px-8">
        <Markdown text={text} variant="document" />
      </div>
      {footer}
    </>
  );
  if (standalone) return <StandaloneCard>{preview}</StandaloneCard>;
  return (
    <ViewerShell
      text={text}
      highlight={highlight}
      footer={footer}
      preview={preview}
      openHref={routes.documentView(docId)}
      citedPreview={(range) => (
        <>
          <CitedPreview text={text} range={range} markdown={true} />
          {footer}
        </>
      )}
    />
  );
}
