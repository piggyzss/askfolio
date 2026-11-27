/**
 * 全屏地图的双指缩放 + 单指拖动的换算 (纯函数; 接手势的 hook 在 use-pan-zoom.ts, 页面是 app/graph/map.tsx).
 *
 * 为什么不每动一下就重新画: 一百多个点和名字每帧重排太慢; 所以手势过程中只给整张图加一层「临时变换」
 * (Animated 的位移 + 缩放, 绕画面中心缩放), 松手后才按新的倍数重新画 (名字按新倍数重新排), 画完再把临时变换清零.
 *
 * 以前会闪跳的三个地方 (作者在真机上看到的), 这里都处理了:
 *   1. 松手时先清零、后重画: 中间有一帧是「旧图 + 没有变换」→ 先跳回去再跳过来. 现在由页面在重画之后才清零 (useLayoutEffect)
 *   2. 单指 ↔ 双指切换时, 已经拖过的距离又算了一遍 → 跳一段. 现在手指数一变, 就把前一段并进「已经走过的」, 从当前位置重新算
 *   3. 倍数到头时松手才卡住 → 缩回一截. 现在过程中就卡住
 *
 * 变换的写法: 屏幕上的点 p → c + s (p − c) + t (c = 画面中心). 两段接起来: 先 a 再 b = { s: b.s·a.s, t: b.s·a.t + b.t }.
 */

import type { View } from "@askfolio/core/concept-map";

export type Transform = { s: number; tx: number; ty: number };
export type Touch = { x: number; y: number };

export const IDENTITY: Transform = { s: 1, tx: 0, ty: 0 };

/** 先 a 后 b */
export function compose(a: Transform, b: Transform): Transform {
  return { s: b.s * a.s, tx: b.s * a.tx + b.tx, ty: b.s * a.ty + b.ty };
}

/** 一段手势的起点: 几根手指、它们的中点、两指距离 */
export type GestureStart = { count: number; cx: number; cy: number; dist: number };

export function anchorOf(touches: Touch[]): GestureStart {
  const n = Math.max(1, touches.length);
  const cx = touches.reduce((s, t) => s + t.x, 0) / n;
  const cy = touches.reduce((s, t) => s + t.y, 0) / n;
  const dist = touches.length >= 2 ? Math.hypot(touches[0].x - touches[1].x, touches[0].y - touches[1].y) : 0;
  return { count: touches.length, cx, cy, dist };
}

/**
 * 这一段手势 (手指数没变) 的变换: 两指 = 绕起点的中点缩放 + 跟着中点移动; 一指 = 只移动.
 * sMin / sMax: 这一段最多能缩放多少 (总倍数卡在范围里).
 */
export function segment(anchor: GestureStart, touches: Touch[], center: Touch, sMin: number, sMax: number): Transform {
  const now = anchorOf(touches);
  const raw = anchor.count >= 2 && touches.length >= 2 && anchor.dist > 0 ? now.dist / anchor.dist : 1;
  const s = Math.min(sMax, Math.max(sMin, raw));
  // 绕中点 a 缩放再挪到 m: p → a + s (p − a) + (m − a), 写成绕画面中心 c 的形式
  return { s, tx: (1 - s) * (anchor.cx - center.x) + (now.cx - anchor.cx), ty: (1 - s) * (anchor.cy - center.y) + (now.cy - anchor.cy) };
}

/** 把临时变换折算进镜头 (屏幕 = 布局 × k + (x, y)) */
export function applyTo(v: View, t: Transform, center: Touch): View {
  return { k: v.k * t.s, x: center.x + t.s * (v.x - center.x) + t.tx, y: center.y + t.s * (v.y - center.y) + t.ty };
}
