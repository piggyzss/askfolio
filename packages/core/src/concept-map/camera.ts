/**
 * 镜头 (网页图谱和手机全屏地图共用, 纯函数): 屏幕坐标 = 布局坐标 × k + (x, y).
 */

import type { Rect } from "./geometry";

export type View = { k: number; x: number; y: number };

/** 一组矩形合起来的外框 */
export function boundsOf(rects: Rect[]): Rect {
  const x0 = Math.min(...rects.map((b) => b.x)),
    x1 = Math.max(...rects.map((b) => b.x + b.w));
  const y0 = Math.min(...rects.map((b) => b.y)),
    y1 = Math.max(...rects.map((b) => b.y + b.h));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** 把 content 整个放进 box 并居中 (倍数在 minK–maxK 之间) */
export function fitInto(content: Rect, box: Rect, { minK = 0, maxK = Infinity } = {}): View {
  const k = Math.max(minK, Math.min(maxK, box.w / content.w, box.h / content.h));
  return { k, x: box.x + box.w / 2 - (content.x + content.w / 2) * k, y: box.y + box.h / 2 - (content.y + content.h / 2) * k };
}

/** 以屏幕上的 (cx, cy) 为中心缩放 f 倍, 倍数卡在 minK–maxK: 那一点下面的内容不动 */
export function zoomAround(v: View, f: number, cx: number, cy: number, minK: number, maxK: number): View {
  const k = Math.min(maxK, Math.max(minK, v.k * f));
  return { k, x: cx - ((cx - v.x) * k) / v.k, y: cy - ((cy - v.y) * k) / v.k };
}
