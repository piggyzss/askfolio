/**
 * 上传规则在前端的唯一来源: 文件选择框的 accept, 页面上的说明文字, 错误提示都从这里取 (格式的名字在文案 t.documents.upload.formats 里).
 *
 * 真正的检查在后端 (services/api: rag/parser 的 FORMATS, max_upload_bytes), 这里只决定 "怎么告诉用户".
 * 后端加了格式要同步改这里 (accept, formats) 和 lib/file-types.ts (名字, 图块配色).
 */

import { formatBytes } from "@askfolio/core/format";
import type { Dictionary } from "@askfolio/core/locales";

// 线上的硬上限是 Vercel 函数的请求体 4.5 MB, 后端设为 4,000,000 (见 docs/log/day03.md 2.8)
const MAX_BYTES = 4_000_000;

export const UPLOAD_RULES = {
  /** <input type="file" accept> */
  accept: ".md,.txt,.pdf,.docx",
  maxSize: formatBytes(MAX_BYTES),
} as const;

/** 格式标签: [".md", ".txt", ...] → ["MD", "TXT", ...] (拖放区的格式小标签) */
export const UPLOAD_EXTENSIONS = UPLOAD_RULES.accept.split(",").map((ext) => ext.replace(".", "").toUpperCase());

/** "Markdown, text, PDF or Word (.docx), up to 4 MB". 给人看的格式名在文案里 (t.documents.upload.formats) */
export function uploadHint(t: Dictionary["documents"]["upload"]): string {
  return t.hint(t.formats, UPLOAD_RULES.maxSize);
}
