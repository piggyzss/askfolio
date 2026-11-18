/**
 * 后端的字符区间按 Python 的字符 (Unicode 码点) 算; JS 字符串按 UTF-16 编码单元计数.
 * 😀 这类基本平面之外的字符 (大多数 emoji) 在 Python 里是 1 个字符, 在 JS 里占 2 个单元 -
 * 直接拿后端的区间去 text.slice, 遇到 emoji 后面的位置会整体错位. 所以截取前先换算.
 */

/** 文本有多少个码点 (区间的上限要和它比, 不能和 text.length 比) */
export function codePointLength(text: string): number {
  let n = 0;
  for (const _ of text) n++;
  return n;
}

/** 第 codePoint 个码点在 JS 字符串里的下标; 超出文本时返回 text.length */
export function utf16Index(text: string, codePoint: number): number {
  let index = 0;
  let seen = 0;
  for (const ch of text) {
    if (seen === codePoint) return index;
    index += ch.length;
    seen++;
  }
  return text.length;
}
