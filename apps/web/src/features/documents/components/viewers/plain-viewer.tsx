"use client";

/**
 * 纯文本查看器 (.txt): Preview 是读起来舒服的样子 - 正文字体, 墨色, 宽松的行距, 限制行宽
 * (纯文本没有格式, "样子" 就是排得好读). 换行和空行就是它的段落, 原样保留 (whitespace-pre-wrap).
 */

import { routes } from "@/lib/routes";
import { CitedPreview } from "./cited-preview";
import { StandaloneCard, ViewerShell } from "./shell";
import type { ViewerProps } from "./types";

export function PlainViewer({ docId, text, highlight, footer, standalone }: ViewerProps) {
  const preview = (
    <>
      <div className="px-5 py-6 md:px-8">
        <p className="max-w-[70ch] text-[15px] leading-7 break-words whitespace-pre-wrap text-ink">{text}</p>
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
          <CitedPreview text={text} range={range} markdown={false} />
          {footer}
        </>
      )}
    />
  );
}
