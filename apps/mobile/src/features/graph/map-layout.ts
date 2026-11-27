/**
 * 全屏地图 (app/graph/map.tsx) 在某个镜头下画什么、画在哪 (纯函数, 页面只管画):
 *   fitMap     整张图放进屏幕 (上面让出标题栏, 下面让出按钮)
 *   mapPills   每一团的团名胶囊 (团的上边正中)
 *   mapNames   放大到点能看清时 (倍数 ≥ NAMES_AT), 屏幕里的点标名字: 重要的先放, 沿半径朝外, 放不下换另一边,
 *              和团名、点、已经放好的名字重叠就不标 (怎么试位置在 @askfolio/core/concept-map 的 labels.ts, 和网页共用)
 * 镜头: 屏幕 = 布局 × k + (x, y).
 */

import { boundsOf, dotBox, firstFree, fitInto, type Anchor, type Graph, type Pt, type Rect, sideSpots, type Stars, textWidth, truncate, type View, weight } from "@askfolio/core/concept-map";

/** 屏幕上 1 个布局单位有多大时开始标知识点的名字 (点的直径大约 8–20 像素) */
export const NAMES_AT = 0.9;
export const NAME_PX = 11;
export const AREA_PX = 12;
export const PILL_H = 26;
/** 名字、团名最宽多少 (超出的截短加「…」): 大约 10–11 个汉字 / 17–18 个英文字母 */
const NAME_MAX_W = 120;
const PILL_MAX_W = 125;

export type Pill = { id: number; label: string; x: number; y: number; w: number };
export type MapName = { id: string; label: string; x: number; y: number; anchor: Anchor; loose: boolean };

const toScreen = (v: View, p: Pt): Pt => ({ x: p.x * v.k + v.x, y: p.y * v.k + v.y });
/** 屏幕上点的半径: 放大时点跟着变大, 但最多 1.5 倍 */
export const dotRadius = (r: number, k: number) => Math.max(2, r * Math.min(1.5, k));

export function fitMap(stars: Stars, box: Rect): View {
  return fitInto(boundsOf([...stars.clusters.values()]), box);
}

export function mapPills(graph: Graph, stars: Stars, v: View): Pill[] {
  return [...stars.clusters].map(([id, c]) => {
    const p = toScreen(v, { x: c.x + c.w / 2, y: c.y + 22 });
    const label = truncate(graph.communities.find((x) => x.id === id)?.title ?? "", PILL_MAX_W, AREA_PX);
    const w = textWidth(label, AREA_PX) + 22;
    return { id, label, x: p.x - w / 2, y: p.y - PILL_H / 2, w };
  });
}

export function mapNames(graph: Graph, stars: Stars, v: View, screen: { w: number; h: number }, pills: Pill[]): MapName[] {
  if (v.k < NAMES_AT) return [];
  const concept = new Map(graph.concepts.map((c) => [c.id, c]));
  const taken: Rect[] = [...pills.map((p) => ({ x: p.x, y: p.y, w: p.w, h: PILL_H })), ...stars.dots.map((d) => dotBox(toScreen(v, d), dotRadius(d.r, v.k)))];
  const onScreen = (p: Pt) => p.x > -20 && p.x < screen.w + 20 && p.y > -20 && p.y < screen.h + 20;
  const out: MapName[] = [];
  for (const d of [...stars.dots].sort((a, b) => weight(concept.get(b.id)!) - weight(concept.get(a.id)!))) {
    const p = toScreen(v, d);
    if (!onScreen(p)) continue;
    const label = truncate(concept.get(d.id)!.name, NAME_MAX_W, NAME_PX);
    const spot = firstFree(sideSpots(p, dotRadius(d.r, v.k) + 4, { x: d.x - d.cx, y: d.y - d.cy }), textWidth(label, NAME_PX), NAME_PX, taken, { below: 0 });
    if (spot) out.push({ id: d.id, label, x: spot[0], y: spot[1], anchor: spot[2], loose: !!d.loose });
  }
  return out;
}
