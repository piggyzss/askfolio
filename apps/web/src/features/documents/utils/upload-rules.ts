/**
 * 上传规则在前端的唯一来源: 文件选择框的 accept, 页面上的说明文字, 错误提示都从这里取 (格式的名字在文案 t.documents.upload.formats 里).
 *
 * 真正的检查在后端 (services/api: rag/parser 的 FORMATS, max_upload_bytes), 这里只决定 "怎么告诉用户".
 * 格式表 (接受哪些后缀, 大小上限) 和每人能存多少 (份数 / 页数) 在 @askfolio/core/formats, 网页和手机共用.
 */

import { formatBytes } from "@askfolio/core/format";
import { FILE_FORMATS, MAX_DOCUMENTS_PER_USER, MAX_PAGES_PER_USER, MAX_UPLOAD_BYTES, UPLOAD_ACCEPT } from "@askfolio/core/formats";
import type { Dictionary } from "@askfolio/core/locales";

export const UPLOAD_RULES = {
  /** <input type="file" accept> */
  accept: UPLOAD_ACCEPT,
  maxSize: formatBytes(MAX_UPLOAD_BYTES),
  /** 每人一共能存多少 (所有知识库加起来; 后端在 documents/services/storage.py 检查) */
  maxDocuments: MAX_DOCUMENTS_PER_USER,
  maxPages: MAX_PAGES_PER_USER,
} as const;

/** 格式标签: ["MD", "TXT", "PDF", "DOCX"] (拖放区的格式小标签) */
export const UPLOAD_EXTENSIONS = FILE_FORMATS.map((f) => f.ext);

/** "Markdown, text, PDF or Word (.docx), up to 4 MB". 给人看的格式名在文案里 (t.documents.upload.formats) */
export function uploadHint(t: Dictionary["documents"]["upload"]): string {
  return t.hint(t.formats, UPLOAD_RULES.maxSize);
}

/** "Up to 30 documents (about 1,500 pages) in total." 上传前就让用户知道, 不等撞上限才说 */
export function storageLimitHint(t: Dictionary["documents"]["upload"]): string {
  return t.storageLimit(UPLOAD_RULES.maxDocuments, UPLOAD_RULES.maxPages);
}
