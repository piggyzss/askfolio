/**
 * 点旁边的名字放在哪 (网页和手机共用, 纯函数): 互不重叠、不压在点上.
 * 做法: 每个名字给几个候选位置 (Spot), 按顺序试, 第一个和已经占了的地方 (taken) 都不重叠的就用.
 * 哪些名字要标、按什么顺序、每个名字有哪些候选位置, 由各端自己定 (网页: utils/concept-map/names.ts; 手机: graph/map.tsx、cluster.tsx).
 */

import { overlaps, type Pt, type Rect, textWidth } from "./geometry";

/** 文字的对齐: start = x 是左边, end = 右边, middle = 中间 (和 SVG 的 textAnchor 一样) */
export type Anchor = "start" | "end" | "middle";
/** 一个候选位置: 文字基线的 (x, y) + 对齐 */
export type Spot = [x: number, y: number, anchor: Anchor];

/** 名字占的框 (宽 w, 字号 f): 从基线往上一个字号高, 往下 below (给 g、y 这类往下伸的字母留的地方) */
export function labelBox([x, y, anchor]: Spot, w: number, f: number, below = 4): Rect {
  return { x: anchor === "start" ? x : anchor === "end" ? x - w : x - w / 2, y: y - f, w, h: f + below };
}

/**
 * 依次试 spots, 第一个和 taken 都不重叠的就用; 用了就把它的框记进 taken (后面的名字会避开它).
 * force = 不管重不重叠都用第一个 (悬停的、必须标的). within = 名字整个要在这个框里 (比如屏幕宽度).
 * below = 框在基线下面留多少 (见 labelBox; 点排得密的地方留少一点, 能多标几个名字).
 */
export function firstFree(
  spots: Spot[],
  w: number,
  f: number,
  taken: Rect[],
  { force = false, within, below }: { force?: boolean; within?: Rect; below?: number } = {},
): Spot | null {
  for (const spot of spots) {
    const box = labelBox(spot, w, f, below);
    if (within && (box.x < within.x || box.x + box.w > within.x + within.w)) continue;
    if (force || !taken.some((o) => overlaps(box, o))) {
      taken.push(box);
      return spot;
    }
  }
  return null;
}

/** 点的左右两侧 (离点 gap): 沿半径朝外的那一侧先试 (outward = 中心 → 点 的方向), 放不下换另一侧 */
export function sideSpots(p: Pt, gap: number, outward: Pt, dy = 4): Spot[] {
  const right: Spot = [p.x + gap, p.y + dy, "start"];
  const left: Spot = [p.x - gap, p.y + dy, "end"];
  return outward.x >= 0 ? [right, left] : [left, right];
}

/** 点占的框 (半径 r, 四周多留 pad) */
export const dotBox = (p: Pt, r: number, pad = 0): Rect => ({ x: p.x - r - pad, y: p.y - r - pad, w: 2 * (r + pad), h: 2 * (r + pad) });

/** 名字太长就截短加「…」: 按量出来的宽度截 (中文一个字比英文字母宽, 按字数截会长短不一) */
export function truncate(text: string, maxWidth: number, font: number): string {
  if (textWidth(text, font) <= maxWidth) return text;
  const chars = [...text];
  let out = "";
  for (const ch of chars) {
    if (textWidth(out + ch + "…", font) > maxWidth) break;
    out += ch;
  }
  return `${out.trimEnd()}…`;
}
