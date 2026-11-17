"use client";

/**
 * Word (.docx) 查看器: Preview 接近 Word 里的排版 (docx-preview 在浏览器里把 docx 渲染成网页);
 * Indexed 是后端转成的 Markdown.
 *
 * 浏览器没有内置的 Word 阅读器 (不像 PDF), 所以要靠 docx-preview 模仿 Word 的排版:
 * 分栏, 文本框这些复杂排版可能走样. 它只在打开 docx 时才加载 (动态 import), 不进其他页面的包.
 * 不提供下载. 「Open in new tab」打开的是我们自己的文档查看页 (同一个查看器, 占满整页),
 * 不是原文件 - 浏览器打不开 .docx, 直接打开只会下载.
 *
 * 安全: 渲染出来的是我们页面上的 DOM, 文档内容是用户上传的, 所以:
 *   - 不渲染 altChunk: 它是嵌在 Word 里的一段 HTML, docx-preview 会放进一个 srcdoc 的 iframe,
 *     和我们的页面同源 - 一份恶意的 docx 就能在我们的域名下执行脚本
 *   - 渲染完把链接清一遍: 只留 http(s) / mailto, javascript: 这类链接点了会执行脚本
 *   - 不加载文档里嵌入的字体, 不渲染批注和修订
 */

import { useEffect, useRef, useState } from "react";
import { useT } from "@/components/layout/locale-provider";
import { routes } from "@/lib/routes";
import { ViewerShell } from "./shell";
import type { ViewerProps } from "./types";

export function DocxViewer({ docId, text, highlight, footer, standalone }: ViewerProps) {
  const fileUrl = routes.api.documentFile(docId);
  // 单独的文档查看页: 只有预览, 白纸直接放在深色背景上 (像 PDF 阅读器), 不套卡片和灰底
  if (standalone) return <OriginalDocx fileUrl={fileUrl} bare />;
  return (
    <ViewerShell
      text={text}
      highlight={highlight}
      footer={footer}
      preview={<OriginalDocx fileUrl={fileUrl} />}
      openHref={routes.documentView(docId)}
    />
  );
}

const SAFE_LINK = /^(https?:|mailto:)/i;

// Word 的项目符号用的是 Symbol / Wingdings 字体里的 "私有区" 字符 (U+F0xx), 不是标准 Unicode:
// 浏览器没有这套映射, 会显示成方框. 换成长得一样的标准字符
const SYMBOLS: Record<string, string> = {
  "\uF0B7": "•", // Symbol 的实心圆点 (最常见的项目符号)
  "\uF0A7": "▪", // Wingdings 的小方块
  "\uF076": "❖",
  "\uF0D8": "➢",
  "\uF0FC": "✓",
  "\uF06F": "o",
};
const PRIVATE_SYMBOL = /[\uF000-\uF0FF]/g;
const toStandard = (text: string) => text.replace(PRIVATE_SYMBOL, (ch) => SYMBOLS[ch] ?? "•");

/** 列表符号在生成的样式里 (::before 的 content), 正文里偶尔也直接插这种字符: 两处都换 */
function fixSymbols(styles: HTMLElement, body: HTMLElement) {
  for (const style of styles.querySelectorAll("style")) {
    if (style.textContent) style.textContent = toStandard(style.textContent);
  }
  const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.nodeValue && PRIVATE_SYMBOL.test(node.nodeValue)) node.nodeValue = toStandard(node.nodeValue);
    PRIVATE_SYMBOL.lastIndex = 0;
  }
}

/** 链接只留 http(s) / mailto (javascript: 这类链接点了会在我们的页面里执行脚本), 外链在新标签页打开 */
function sanitizeLinks(body: HTMLElement) {
  for (const a of body.querySelectorAll("a")) {
    const href = a.getAttribute("href") ?? "";
    if (!SAFE_LINK.test(href)) {
      a.removeAttribute("href");
    } else {
      a.target = "_blank";
      a.rel = "noopener noreferrer";
    }
  }
}

/** bare: 不要灰底, 也不要撑满抽屉的高度 (单独的文档查看页里, 白纸直接放在深色背景上) */
function OriginalDocx({ fileUrl, bare = false }: { fileUrl: string; bare?: boolean }) {
  const bodyRef = useRef<HTMLDivElement>(null);
  const styleRef = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const t = useT().documents.viewer;

  useEffect(() => {
    const controller = new AbortController();
    (async () => {
      try {
        const res = await fetch(fileUrl, { signal: controller.signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const blob = await res.blob();
        const { renderAsync } = await import("docx-preview");
        const body = bodyRef.current;
        const styles = styleRef.current;
        if (controller.signal.aborted || !body || !styles) return;
        await renderAsync(blob, body, styles, {
          inWrapper: true,
          // 按抽屉的宽度排版: Word 的页面是 A4 宽 (约 794px), 比抽屉宽
          ignoreWidth: true,
          ignoreHeight: true,
          ignoreFonts: true,
          renderAltChunks: false,
          renderComments: false,
          renderChanges: false,
        });
        // 排版的整理全在 CSS 里 (globals.css 的 .docx-original); JS 只做 CSS 做不到的两件事
        fixSymbols(styles, body);
        sanitizeLinks(body);
        setState("ready");
      } catch (e) {
        if (!controller.signal.aborted) {
          console.error("docx preview failed", e);
          setState("failed");
        }
      }
    })();
    return () => controller.abort();
  }, [fileUrl]);

  return (
    <>
      {state === "loading" && (
        <p className={`px-5 py-10 text-center text-sm ${bare ? "text-viewer-text" : "text-graphite"}`}>{t.docxLoading}</p>
      )}
      {state === "failed" && (
        <p className={`px-5 py-10 text-center text-sm ${bare ? "text-viewer-text" : "text-graphite"}`}>
          {t.docxFailed}
        </p>
      )}
      <div ref={styleRef} />
      {/* 灰底铺满抽屉的内容区 (和 PDF 的 iframe 一样高), 纸短的时候下面不会断成两截 */}
      <div
        ref={bodyRef}
        className={`docx-original min-w-0 overflow-x-auto ${bare ? "docx-bare" : "min-h-[calc(100dvh-10rem)] bg-canvas"}`}
      />
    </>
  );
}
