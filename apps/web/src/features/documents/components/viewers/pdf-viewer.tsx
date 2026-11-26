"use client";

/**
 * PDF 查看器: Preview 是原文件, 用浏览器自带的 PDF 阅读器 (<iframe>): 版面, 图片都在, 缩放, 翻页, 搜索都是现成的.
 *
 * 引用只能在 Indexed 里精确标亮, 原 PDF 的页面上找不回字符位置. 但能查出它在第几页 (pages), 上方给一个 "在原文件第 N 页查看",
 * 切到 Preview 时用 #page=N 让浏览器的阅读器直接翻到那一页.
 *
 * 「Open in new tab」直接打开原文件 (浏览器自带的阅读器占满整个标签页, 比我们再包一层好用),
 * 不是我们的文档查看页 - 其他格式打开的是查看页. 手机上嵌在页面里的 PDF 不好用 (iOS 只显示第一页), 尤其需要它.
 */

import { useState } from "react";
import { useT } from "@/components/layout/locale-provider";
import { buttonClasses } from "@/components/ui/button";
import { routes } from "@/lib/routes";
import { pageAt } from "@askfolio/core/pdf-pages";
import { ViewerShell } from "./shell";
import { validRange } from "./text-view";
import type { ViewerProps } from "./types";

// standalone 用不到: PDF 的「Open in new tab」直接打开原文件, 不进单独的文档查看页
export function PdfViewer({ docId, text, pages, highlight, footer }: ViewerProps) {
  const range = validRange(text, highlight);
  const citedPage = range && pages?.length ? pageAt(pages, range.from) : undefined;
  // 预览时翻到哪一页: 从 "在原文件第 N 页查看" 切过去时是引用所在的页
  const [page, setPage] = useState<number | undefined>(undefined);
  const t = useT().documents.viewer;
  const fileUrl = routes.api.documentFile(docId);
  const src = page ? `${fileUrl}#page=${page}` : fileUrl;

  return (
    <ViewerShell
      text={text}
      highlight={highlight}
      footer={footer}
      // key: 换页时重新挂载 - 只改 src 的 #page, 有的浏览器不会翻页
      preview={<iframe key={src} src={src} title="PDF" className="block h-[calc(100dvh-10rem)] min-h-96 w-full bg-canvas" />}
      // 新标签页里打开原文件, 翻到正在看的那一页
      openHref={src}
      indexedBanner={(showPreview) =>
        citedPage && (
          <p className="flex items-center gap-2 border-b border-line px-5 py-2.5 text-sm text-graphite md:px-6">
            {t.pdfCitedPage(citedPage)}
            <button
              type="button"
              className={buttonClasses("ghost", "sm")}
              onClick={() => {
                setPage(citedPage);
                showPreview();
              }}
            >
              {t.pdfViewPage}
            </button>
          </p>
        )
      }
    />
  );
}
