/**
 * 镜头: 屏幕坐标 = 布局坐标 × k + (x, y). 纯函数.
 */

import { type Rect, type Size } from "@askfolio/core/concept-map";

export type View = { k: number; x: number; y: number };

/**
 * 把要显示的东西放进画布 (上面留出按钮那一行).
 *   一般情况: 放进说明卡左边剩下的地方 (宽 availW), 最多 1 倍, 太大就缩一点 (最少 0.6)
 *   keepScale (图模式的领域视图): 按整个画布定倍数 (可以到 1.1); 说明卡出现时不缩小 (缩小了字又看不清),
 *            只整体往左挪, 让右边那一列露出来
 */
export function fitView(shown: Rect[], canvas: Size, availW: number, keepScale: boolean): View {
  const x0 = Math.min(...shown.map((b) => b.x)),
    x1 = Math.max(...shown.map((b) => b.x + b.w));
  const y0 = Math.min(...shown.map((b) => b.y)),
    y1 = Math.max(...shown.map((b) => b.y + b.h));
  const y = (k: number) => canvas.h / 2 + 12 - ((y0 + y1) / 2) * k;
  if (keepScale) {
    const k = Math.max(0.6, Math.min(1.1, (canvas.w - 48) / (x1 - x0), (canvas.h - 96) / (y1 - y0)));
    const centered = canvas.w / 2 - ((x0 + x1) / 2) * k;
    return { k, x: Math.min(centered, availW - 24 - x1 * k), y: y(k) };
  }
  const k = Math.max(0.6, Math.min(1, (availW - 48) / (x1 - x0), (canvas.h - 96) / (y1 - y0)));
  return { k, x: availW / 2 - ((x0 + x1) / 2) * k, y: y(k) };
}

/** 以 (cx, cy) 为中心缩放 f 倍 (0.4–2 倍之间) */
export function zoomAround(v: View, f: number, cx: number, cy: number): View {
  const k = Math.min(2, Math.max(0.4, v.k * f));
  return { k, x: cx - ((cx - v.x) * k) / v.k, y: cy - ((cy - v.y) * k) / v.k };
}
