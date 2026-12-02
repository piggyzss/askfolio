/**
 * 星星 (额度, docs/ideas/platform/stars.md) 的形状: 网页和手机各自用 SVG 画, 形状数据只在这里算一份.
 *
 * 星星是「胖胖的圆角五角星」: 一个尖五角星外面再包一圈圆角 (等于用很粗的圆头线描一遍).
 * 设计稿里是用粗描边 + 遮罩画的; 手机端的插画渲染不支持遮罩, 所以这里直接把「包了一圈以后的轮廓」算成一条路径:
 *
 *        尖角 (凸)  → 绕着顶点画一段半径 round 的圆弧
 *        凹角       → 两条边各往外平移 round, 取交点
 *
 * 右半边的暗面 = 这个轮廓切掉 x < 中线的部分 (多边形裁剪), 也是一条路径. 两面都是平涂, 不用渐变.
 *
 *   big    大号插画 (viewBox 0 0 100 100): 身体 + 暗面 + 高光, 表情另外叠 (faces)
 *   small  小号 (viewBox 0 0 24 24, 13–20px 跟着数字): 深黄外圈 + 身体 + 暗面, 没有表情
 */

type Pt = readonly [number, number];

function starPoints(cx: number, cy: number, R: number, r: number): Pt[] {
  return Array.from({ length: 10 }, (_, i) => {
    const a = ((-90 + i * 36) * Math.PI) / 180;
    const rr = i % 2 ? r : R;
    return [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr] as const;
  });
}

function intersect(p1: Pt, d1: Pt, p2: Pt, d2: Pt): Pt {
  const det = d1[0] * d2[1] - d1[1] * d2[0];
  const t = ((p2[0] - p1[0]) * d2[1] - (p2[1] - p1[1]) * d2[0]) / det;
  return [p1[0] + d1[0] * t, p1[1] + d1[1] * t];
}

/** 尖五角星往外包一圈 round 宽的圆角以后的轮廓 (圆弧用 arcSteps 段折线近似, 顺时针). */
export function roundedStar(cx: number, cy: number, R: number, r: number, round: number, arcSteps = 10): Pt[] {
  const p = starPoints(cx, cy, R, r);
  const n = p.length;
  // 每条边往外的法线 (点是顺时针排的, 屏幕坐标 y 朝下: 外法线 = (dy, -dx) 归一化)
  const normal = (a: Pt, b: Pt): Pt => {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy);
    return [dy / len, -dx / len];
  };
  const out: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const prev = p[(i + n - 1) % n];
    const cur = p[i];
    const next = p[(i + 1) % n];
    const n1 = normal(prev, cur);
    const n2 = normal(cur, next);
    if (i % 2 === 0) {
      // 尖角: 从上一条边的法线方向转到下一条边的法线方向, 绕着顶点画圆弧
      let a1 = Math.atan2(n1[1], n1[0]);
      let a2 = Math.atan2(n2[1], n2[0]);
      if (a2 < a1) a2 += Math.PI * 2;
      for (let k = 0; k <= arcSteps; k++) {
        const a = a1 + ((a2 - a1) * k) / arcSteps;
        out.push([cur[0] + Math.cos(a) * round, cur[1] + Math.sin(a) * round]);
      }
    } else {
      // 凹角: 两条平移过的边的交点
      const d1: Pt = [cur[0] - prev[0], cur[1] - prev[1]];
      const d2: Pt = [next[0] - cur[0], next[1] - cur[1]];
      const q1: Pt = [prev[0] + n1[0] * round, prev[1] + n1[1] * round];
      const q2: Pt = [cur[0] + n2[0] * round, cur[1] + n2[1] * round];
      out.push(intersect(q1, d1, q2, d2));
    }
  }
  return out;
}

/** 多边形只留 x >= cut 的部分 (Sutherland–Hodgman, 一条竖线). */
export function rightOf(poly: Pt[], cut: number): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const ina = a[0] >= cut;
    const inb = b[0] >= cut;
    if (ina) out.push(a);
    if (ina !== inb) {
      const t = (cut - a[0]) / (b[0] - a[0]);
      out.push([cut, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out;
}

export function toPath(poly: Pt[]): string {
  return poly.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(2)} ${y.toFixed(2)}`).join("") + "Z";
}

const bigBody = roundedStar(50, 54, 40, 25, 8);
const smallBody = roundedStar(12, 12.9, 9.4, 5.9, 1.6, 6);

/** 大号 (viewBox 0 0 100 100). shadow 是脚下的影子 (ellipse), highlight 是左上的高光 (ellipse, 转 -30°). */
export const BIG_STAR = {
  body: toPath(bigBody),
  shade: toPath(rightOf(bigBody, 50)),
  shadeOpacity: 0.55,
  highlight: { cx: 30, cy: 38, rx: 5, ry: 2.6, rotate: -30, opacity: 0.75 },
  shadow: { cx: 50, cy: 96, rx: 26, ry: 3, opacity: 0.08 },
} as const;

/** 小号 (viewBox 0 0 24 24): 先画深黄外圈 (edge), 再画身体, 再画暗面. */
export const SMALL_STAR = {
  edge: toPath(roundedStar(12, 12.9, 9.4, 5.9, 2.6, 6)),
  body: toPath(smallBody),
  shade: toPath(rightOf(smallBody, 12)),
} as const;

export type StarMood = "happy" | "wow" | "sleep";

/** 表情 (大号, 和 Folio 一样的眼睛和腮红). 颜色: ink = artInk, white = 白, cheek = artPeach. */
export type FacePart =
  | { kind: "ellipse"; cx: number; cy: number; rx: number; ry: number; fill: "ink" | "white" | "cheek" }
  | { kind: "stroke"; d: string; width: number };

const CHEEKS: FacePart[] = [
  { kind: "ellipse", cx: 35.5, cy: 59, rx: 4, ry: 2.6, fill: "cheek" },
  { kind: "ellipse", cx: 64.5, cy: 59, rx: 4, ry: 2.6, fill: "cheek" },
];

export const STAR_FACES: Record<StarMood, FacePart[]> = {
  happy: [
    ...CHEEKS,
    { kind: "ellipse", cx: 42, cy: 52, rx: 3, ry: 3.7, fill: "ink" },
    { kind: "ellipse", cx: 58, cy: 52, rx: 3, ry: 3.7, fill: "ink" },
    { kind: "ellipse", cx: 43, cy: 50.8, rx: 1.05, ry: 1.05, fill: "white" },
    { kind: "ellipse", cx: 59, cy: 50.8, rx: 1.05, ry: 1.05, fill: "white" },
    { kind: "stroke", d: "M46 59.5q4 3.6 8 0", width: 2.1 },
  ],
  wow: [
    ...CHEEKS,
    { kind: "ellipse", cx: 42, cy: 52, rx: 3.4, ry: 4.2, fill: "ink" },
    { kind: "ellipse", cx: 58, cy: 52, rx: 3.4, ry: 4.2, fill: "ink" },
    { kind: "ellipse", cx: 43.1, cy: 50.6, rx: 1.2, ry: 1.2, fill: "white" },
    { kind: "ellipse", cx: 59.1, cy: 50.6, rx: 1.2, ry: 1.2, fill: "white" },
    { kind: "ellipse", cx: 50, cy: 61.5, rx: 2.6, ry: 3.1, fill: "ink" },
  ],
  sleep: [
    ...CHEEKS,
    { kind: "stroke", d: "M38.5 52q3.5 3.2 7 0M54.5 52q3.5 3.2 7 0", width: 2.2 },
    { kind: "stroke", d: "M47.5 60.5q2.5 1.6 5 0", width: 2 },
  ],
};

/** 「已掌握」的奖章 (viewBox 0 0 24 24): 淡紫两条缎带 + 金色圆章里一个对勾. 不放星星, 免得和额度的星星混. */
export const MEDAL = {
  ribbonLeft: "M7 1.5h4l1.6 6.5-4.2 1.6z",
  ribbonRight: "M17 1.5h-4l-1.6 6.5 4.2 1.6z",
  outer: { cx: 12, cy: 15, r: 7.4 },
  inner: { cx: 12, cy: 15, r: 5.6 },
  check: "M9 15.2l2.1 2 3.9-4",
} as const;
