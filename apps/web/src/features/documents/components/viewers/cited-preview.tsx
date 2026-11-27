"use client";

/**
 * 带引用的 Preview (Markdown / 纯文本): 从回答的引用点过来时, 在排好版的正文里把被引用的那几段框进一张淡紫卡片, 打开时滚到卡片.
 * 和手机的文档详情同一套规则 (apps/mobile/src/features/source/cited-indexed.tsx):
 *   - 正文按段切开 (@askfolio/core/source-blocks: 空行分段, 标题和 ``` 代码块各自成一段), 每段照常渲染;
 *     这两种格式的 Preview 渲染的就是规范文本, 所以能按字符区间找回被引用的段落
 *   - 区间碰到的段落完整地框进卡片 (句子不被拆开), 标题留在卡片外面
 * Word 的 Preview 模仿原文件的排版、PDF 是原件, 找不回位置: 它们从引用点过来时仍然停在 Indexed (shell.tsx).
 */

import { useEffect, useMemo, useRef } from "react";
import { utf16Index } from "@askfolio/core/offsets";
import { type Block, citedSpan, toBlocks } from "@askfolio/core/source-blocks";
import { useT } from "@/components/layout/locale-provider";
import { Markdown } from "@/components/markdown/markdown";
import type { Range } from "./types";

export function CitedPreview({ text, range, markdown }: { text: string; range: Range; markdown: boolean }) {
  const t = useT().documents.viewer;
  const cardRef = useRef<HTMLDivElement>(null);
  const blocks = useMemo(() => toBlocks(text, markdown), [text, markdown]);
  // 区间按码点算 (和后端一致), 切分用的是 JS 下标: 先换过来
  const span = citedSpan(blocks, utf16Index(text, range.from), utf16Index(text, range.to));

  // 打开时滚到卡片 (上方留出吸顶顶栏的高度: scroll-mt)
  useEffect(() => {
    cardRef.current?.scrollIntoView({ block: "start" });
  }, []);

  const render = (list: Block[]) =>
    list.map((block) => {
      const part = text.slice(block.start, block.end);
      return markdown ? (
        <Markdown key={block.start} text={part} variant="document" />
      ) : (
        <p key={block.start} className="max-w-[70ch] break-words whitespace-pre-wrap">{part}</p>
      );
    });

  // 区间里只有标题之类找不到正文段落: 不框, 照常显示整篇
  if (!span) return <div className="min-w-0 space-y-4 px-5 py-6 text-[15px] leading-7 text-ink md:px-8">{render(blocks)}</div>;
  return (
    <div className="min-w-0 space-y-4 px-5 py-6 text-[15px] leading-7 text-ink md:px-8">
      {render(blocks.slice(0, span[0]))}
      <div ref={cardRef} data-testid="cited" className="scroll-mt-16 space-y-4 rounded-2xl border border-brand/20 bg-brand/[0.07] px-4 py-3">
        <p className="font-mono text-xs text-brand">{t.cited}</p>
        {render(blocks.slice(span[0], span[1] + 1))}
      </div>
      {render(blocks.slice(span[1] + 1))}
    </div>
  );
}
