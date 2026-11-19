"use client";

/**
 * 规范文本原样显示 (Indexed 视图), 引用的那一段标亮并滚到开头.
 *
 * 高亮只能落在规范文本上: 引用是规范文本里的字符区间, 渲染后的 Markdown, 原 PDF 页面里都找不回这个位置.
 */

import { useEffect, useRef } from "react";
import { codePointLength, utf16Index } from "@askfolio/core/offsets";
import type { Range } from "./types";

/**
 * 区间不合法 (比如原文太长只显示了前面一部分, 区间在被截掉的地方) 就当没有.
 * 区间按码点算 (和后端一致, PDF 查页码也用它), 所以上限要和码点数比, 不能和 text.length 比.
 */
export function validRange(text: string, highlight?: Range): Range | undefined {
  return highlight && highlight.from >= 0 && highlight.from < highlight.to && highlight.to <= codePointLength(text)
    ? highlight
    : undefined;
}

export function TextView({ text, range }: { text: string; range?: Range }) {
  const markRef = useRef<HTMLElement>(null);
  // 截取前把码点区间换成 JS 下标: 前面有 emoji 时, 直接 slice 会整体错位 (见 offsets.ts)
  const from = range ? utf16Index(text, range.from) : 0;
  const to = range ? utf16Index(text, range.to) : 0;

  // 打开时滚到高亮那段的开头 (段落可能很长, 滚到中间会错过开头).
  // 上方留出吸顶顶栏的高度 (mark 上的 scroll-mt), 开头不会被它挡住
  useEffect(() => {
    markRef.current?.scrollIntoView({ block: "start" });
  }, []);

  return (
    <pre className="overflow-x-auto px-5 py-5 font-mono text-sm leading-6 break-words whitespace-pre-wrap text-ink md:px-6">
      {range ? (
        <>
          {text.slice(0, from)}
          <mark ref={markRef} className="scroll-mt-16 rounded-sm bg-brand/15 text-ink ring-2 ring-brand/15">
            {text.slice(from, to)}
          </mark>
          {text.slice(to)}
        </>
      ) : (
        text
      )}
    </pre>
  );
}
