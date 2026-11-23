/**
 * 文件格式在网页上的样子. 格式表本身 (扩展名, 图块颜色, 上传接受的后缀) 在 @askfolio/core/formats, 网页和手机共用;
 * 这里只补网页独有的: 图块的浅色底类名 (Tailwind 只认源码里完整出现的类名, 所以不能从颜色名拼出来).
 */

import { type FileFormat, formatOf, type FormatColor } from "@askfolio/core/formats";
import type { Dictionary } from "@askfolio/core/locales";

const TILE: Record<FormatColor, string> = {
  lilac: "bg-art-lilac/15",
  peach: "bg-art-peach/20",
  sky: "bg-art-sky/20",
  butter: "bg-cream",
};

/** 格式 + 网页图块的底色类名 */
export function fileType(contentType: string): FileFormat & { tile: string } {
  const format = formatOf(contentType);
  return { ...format, tile: TILE[format.color] };
}

/** 格式的人话名称 (列表的小字, 文档抽屉的元信息): 文案在 t.documents.fileTypes */
export function fileTypeLabel(contentType: string, t: Dictionary["documents"]): string {
  return t.fileTypes[formatOf(contentType).ext];
}
