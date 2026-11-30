/**
 * 支持上传的文件格式: 网页和手机 App 共用这一份 (各写一份就会对不上).
 *
 * 后端的来源是 services/api 的 rag/parser (FORMATS); 后端加一种格式, 前端只改这一张表 (再给新格式补一句文案).
 * 只管「怎么展示 / 让用户选哪些文件」. 文档内容怎么渲染不看文件格式, 看后端返回的 text_format
 * (不管原文件是什么, 后端都已经转成了一份规范文本: Markdown 或纯文本).
 */

/** 文件图块插画的颜色 (art-* 粉彩色) */
export type FormatColor = "lilac" | "sky" | "peach" | "butter";

export type FileFormat = {
  /** 后端存的 content_type */
  mime: string;
  /** 文件图块上的扩展名, 也是给人看的格式名的键 (文案 t.documents.fileTypes[ext]) */
  ext: "MD" | "TXT" | "PDF" | "DOCX" | "FILE";
  /** 上传时接受的后缀 */
  extensions: string[];
  color: FormatColor;
};

export const FILE_FORMATS: FileFormat[] = [
  { mime: "text/markdown", ext: "MD", extensions: [".md"], color: "lilac" },
  { mime: "text/plain", ext: "TXT", extensions: [".txt"], color: "peach" },
  { mime: "application/pdf", ext: "PDF", extensions: [".pdf"], color: "sky" },
  { mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", ext: "DOCX", extensions: [".docx"], color: "butter" },
];

/** 不认识的类型 (后端加了格式, 前端还没跟上) 也能正常显示 */
export const UNKNOWN_FORMAT: FileFormat = { mime: "", ext: "FILE", extensions: [], color: "sky" };

/** 按 content_type 找格式 */
export function formatOf(contentType: string): FileFormat {
  return FILE_FORMATS.find((f) => f.mime === contentType) ?? UNKNOWN_FORMAT;
}

/** 按文件名的后缀找格式 (还没上传完、只知道文件名的时候) */
export function formatOfFilename(filename: string): FileFormat {
  const dot = filename.lastIndexOf(".");
  const suffix = dot >= 0 ? filename.slice(dot).toLowerCase() : "";
  return FILE_FORMATS.find((f) => f.extensions.includes(suffix)) ?? UNKNOWN_FORMAT;
}

/** 文件选择框的 accept: ".md,.txt,.pdf,.docx" */
export const UPLOAD_ACCEPT = FILE_FORMATS.flatMap((f) => f.extensions).join(",");

/** 系统文件选择器 (手机) 认的类型: 各格式的 MIME, Markdown 有的系统叫 text/x-markdown */
export const UPLOAD_MIME_TYPES = [...FILE_FORMATS.map((f) => f.mime), "text/x-markdown"];

/** 上传大小上限. 线上的硬上限是 Vercel 函数的请求体 4.5 MB, 后端设为 4,000,000 (见 docs/log/day03.md 2.8) */
export const MAX_UPLOAD_BYTES = 4_000_000;

/**
 * 每人能存多少 (所有知识库加起来): 30 份文档 / 约 1,500 页. 上传前就告诉用户 (上传按钮的说明, 手机的上传方块).
 * 后端的来源是 services/api/app/core/config.py 的 max_documents_per_user (30) / max_chunks_per_user (3000 个子块),
 * 对用户说的「页」= 子块数 ÷ 2 (documents/services/storage.py 的 CHUNKS_PER_PAGE). 后端改了这里要跟着改.
 * 为什么是这个数: docs/ideas/engineering/storage-limits.md
 */
export const MAX_DOCUMENTS_PER_USER = 30;
export const MAX_PAGES_PER_USER = 1_500;
