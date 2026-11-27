/**
 * 网页图谱的镜头怎么摆 (纯函数). 镜头本身 (View: 屏幕 = 布局 × k + (x, y))、外框、绕一点缩放在 @askfolio/core/concept-map 的 camera.ts.
 */

import { boundsOf, type Rect, type Size, type View } from "@askfolio/core/concept-map";

/** 网页上缩放的范围 */
export const K_MIN = 0.4;
export const K_MAX = 2;

/**
 * 把要显示的东西放进画布 (上面留出按钮那一行).
 *   一般情况: 放进说明卡左边剩下的地方 (宽 availW), 最多 1 倍, 太大就缩一点 (最少 0.6)
 *   keepScale (图模式的领域视图): 按整个画布定倍数 (可以到 1.1); 说明卡出现时不缩小 (缩小了字又看不清),
 *            只整体往左挪, 让右边那一列露出来
 */
export function fitView(shown: Rect[], canvas: Size, availW: number, keepScale: boolean): View {
  const b = boundsOf(shown);
  const x0 = b.x,
    x1 = b.x + b.w;
  const y = (k: number) => canvas.h / 2 + 12 - (b.y + b.h / 2) * k;
  if (keepScale) {
    const k = Math.max(0.6, Math.min(1.1, (canvas.w - 48) / b.w, (canvas.h - 96) / b.h));
    const centered = canvas.w / 2 - ((x0 + x1) / 2) * k;
    return { k, x: Math.min(centered, availW - 24 - x1 * k), y: y(k) };
  }
  const k = Math.max(0.6, Math.min(1, (availW - 48) / b.w, (canvas.h - 96) / b.h));
  return { k, x: availW / 2 - ((x0 + x1) / 2) * k, y: y(k) };
}
