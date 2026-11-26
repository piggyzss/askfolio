/**
 * 字符位置 → PDF 的第几页 (从 1 数; 网页和手机的「高亮的段落在第 N 页」共用). pages[i] 是第 i + 1 页在规范文本里的起点 (后端 rag/parser/pdf.py).
 * 找最后一个起点 <= 位置的页 (二分查找). 没有文字的页起点和下一页相同, 所以不会落到空白页上.
 */
export function pageAt(pages: readonly number[], position: number): number {
  let lo = 0;
  let hi = pages.length - 1;
  let found = 0;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (pages[mid] <= position) {
      found = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return found + 1;
}
