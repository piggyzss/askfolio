/**
 * 查看器登记表: 每种文件格式对应一个查看器 (策略模式).
 *
 * 文档抽屉 (document-detail.tsx) 只做一件事: viewerFor(格式) 拿到一个查看器, 把同样的参数 (ViewerProps) 交给它.
 * 怎么显示 (要不要 Preview / Source, 有没有原文件视图) 全在各个查看器里, 抽屉里没有 if (pdf) ... else if (md) ...
 * 加一种格式 = 写一个查看器 (或者复用已有的) + 在这里加一行.
 *
 * 几个查看器共用的外壳 (两个视图, 顶栏, 带高亮的原文) 在 shell.tsx: 每个查看器只提供 "Preview 显示什么".
 */

import { DocxViewer } from "./docx-viewer";
import { MarkdownViewer } from "./markdown-viewer";
import { PdfViewer } from "./pdf-viewer";
import { PlainViewer } from "./plain-viewer";
import type { Viewer } from "./types";

export type { Range, ViewerProps } from "./types";

const VIEWERS: Record<string, Viewer> = {
  "text/markdown": MarkdownViewer,
  "text/plain": PlainViewer,
  "application/pdf": PdfViewer,
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": DocxViewer,
};

/** 不认识的格式 (后端加了格式, 前端还没跟上): 按规范文本的格式兜底, 照样能看 */
export function viewerFor(contentType: string, textFormat: "markdown" | "plain"): Viewer {
  return VIEWERS[contentType] ?? (textFormat === "markdown" ? MarkdownViewer : PlainViewer);
}
