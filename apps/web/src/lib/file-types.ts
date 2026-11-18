/**
 * 支持的文件格式在前端的唯一来源: 给人看的名字, 文件图块上的扩展名和配色.
 *
 * 后端的来源是 services/api 的 rag/parser (FORMATS); 加一种格式, 前端只改这里和 upload-rules.ts.
 * 注意它只管 "怎么展示这个文件". 文档内容怎么渲染 (Markdown 还是原样显示) 不看文件格式,
 * 看后端返回的 text_format: 不管原文件是什么, 后端都已经转成了一份规范文本 (Markdown 或纯文本).
 */

type FileType = {
  /** 列表小字, 文档抽屉元信息里的名字 */
  label: string;
  /** 文件图块上的扩展名 */
  ext: string;
  /** 文件图块插画的颜色 (art-* 粉彩色) */
  color: "lilac" | "sky" | "peach" | "butter";
  /** 图块的浅色底. 写成完整的类名: Tailwind 只认源码里完整出现的类名 */
  tile: string;
};

const FILE_TYPES: Record<string, FileType> = {
  "text/markdown": { label: "Markdown", ext: "MD", color: "lilac", tile: "bg-art-lilac/15" },
  "text/plain": { label: "Plain text", ext: "TXT", color: "peach", tile: "bg-art-peach/20" },
  "application/pdf": { label: "PDF", ext: "PDF", color: "sky", tile: "bg-art-sky/20" },
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": {
    label: "Word",
    ext: "DOCX",
    color: "butter",
    tile: "bg-art-butter/25",
  },
};

/** 不认识的类型 (以后后端加了格式, 前端还没跟上) 也能正常显示 */
export function fileType(contentType: string): FileType {
  return FILE_TYPES[contentType] ?? { label: contentType, ext: "FILE", color: "sky", tile: "bg-art-sky/20" };
}

/**
 * 文件类型的人话名称: 列表的小字, 文档抽屉的元信息用.
 * Markdown / PDF / Word 是专有名词, 两种语言一样; 只有 "Plain text" 中文写成 "纯文本"
 */
export function fileTypeLabel(contentType: string, locale: "en" | "zh" = "en"): string {
  const { label } = fileType(contentType);
  return locale === "zh" && label === "Plain text" ? "纯文本" : label;
}
