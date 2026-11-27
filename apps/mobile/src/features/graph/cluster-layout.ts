/**
 * 一团的联系图怎么排 (app/graph/cluster.tsx 用; 纯函数, 页面只管画). 从上到下三层, 线不压树、也不穿过知识点:
 *
 *   树      这一团的放射树 (和全屏地图同一棵, 来自 starLayout), 放大到页面宽, 每个点标名字;
 *           整团转一个角度, 让「有跨团联系的点」的平均方向朝正下方 (线往下连, 不用绕过树)
 *   关系名  一条带子, 每条联系一行 (彼此不重叠)
 *   知识点  有联系的别的领域的知识点, 按连着的树上的点从左到右排 (线少交叉), 每排最多 COLS 个;
 *           后面几排没排满时放在上一排两个知识点之间的空隙下面, 连下来的线从空隙里穿过
 *
 * 每条线: 树上的点 → 关系名 (自己那一行) → 下面的知识点, 两段三次曲线.
 */

import { dotBox, firstFree, type Graph, linksOfArea, type Rect, type Relation, sideSpots, type Stars, type Anchor, textWidth, truncate } from "@askfolio/core/concept-map";

export const NAME_PX = 10.5; // 树上名字的字号
export const LABEL_PX = 10.5; // 关系名的字号
export const CHIP_PX = 11.5; // 下面知识点的字号
export const AREA_PX = 10; // 知识点下面「属于哪个领域」的字号
const COLS = 3; // 下面一排最多几个
const ROW_H = 64;
const LABEL_H = 26; // 关系名那条带子里一行的高
const SIDE = 110; // 树左右各留出名字的宽
const K_MAX = 2.4;
/** 树上名字最宽多少: 大约 9 个汉字 / 16 个英文字母 (太长的名字占地方, 旁边的名字就放不下了) */
const NAME_MAX_W = 100;

export type TreeDot = { x: number; y: number; r: number; loose: boolean };
export type TreeName = { id: string; label: string; x: number; y: number; anchor: Anchor };
/** 一条联系: 在 linksOfArea 里是第 k 条; me = 这一团里的点, other = 别的领域的点 */
export type ClusterLink = {
  k: number;
  r: Relation;
  me: string;
  other: string;
  /** 线 (SVG path) */
  path: string;
  /** 关系名的胶囊: 中心 (lx, ly), 宽 lw; 没有关系名时 label 为空 */
  label: string;
  lx: number;
  ly: number;
  lw: number;
  /** 下面的知识点: 中心 (x, y), 胶囊宽 chipW, 这一格宽 cellW */
  x: number;
  y: number;
  cellW: number;
  chip: string;
  chipW: number;
  otherArea: number;
  areaName: string;
};
export type ClusterLayout = { pos: Map<string, TreeDot>; names: TreeName[]; links: ClusterLink[]; height: number };

export function clusterLayout(graph: Graph, stars: Stars, areaId: number, W: number, bottomPad = 8): ClusterLayout {
  const concept = new Map(graph.concepts.map((c) => [c.id, c]));
  const mine = stars.dots.filter((d) => d.area === areaId);
  const outs = linksOfArea(graph, areaId).map(({ r }, k) => {
    const out = concept.get(r.source)?.community === areaId;
    return { k, r, me: out ? r.source : r.target, other: out ? r.target : r.source };
  });

  // 转一个角度: 有跨团联系的点的平均方向转到正下方
  let vx = 0,
    vy = 0;
  for (const d of mine)
    if (outs.some((o) => o.me === d.id)) {
      const l = Math.hypot(d.x - d.cx, d.y - d.cy) || 1;
      vx += (d.x - d.cx) / l;
      vy += (d.y - d.cy) / l;
    }
  const rot = vx || vy ? Math.PI / 2 - Math.atan2(vy, vx) : 0;
  const R = Math.max(30, ...mine.map((d) => Math.hypot(d.x - d.cx, d.y - d.cy) + d.r));
  const k = Math.min((W - SIDE) / (2 * R), K_MAX);
  const cx = W / 2,
    cy = R * k + 24;
  const pos = new Map<string, TreeDot>(
    mine.map((d) => {
      const lx = d.x - d.cx,
        ly = d.y - d.cy;
      return [d.id, { x: cx + (lx * Math.cos(rot) - ly * Math.sin(rot)) * k, y: cy + (lx * Math.sin(rot) + ly * Math.cos(rot)) * k, r: d.loose ? 3.5 : d.r * 1.2, loose: !!d.loose }];
    }),
  );

  // 名字: 沿半径朝外, 互不重叠, 不出页面 (大的点先放)
  const taken: Rect[] = [...pos.values()].map((p) => dotBox(p, p.r));
  const page = { x: 0, y: 0, w: W, h: Infinity };
  const names: TreeName[] = [];
  for (const d of [...mine].sort((a, b) => b.r - a.r)) {
    const p = pos.get(d.id)!;
    const label = truncate(concept.get(d.id)?.name ?? "", NAME_MAX_W, NAME_PX);
    const spot = firstFree(sideSpots(p, p.r + 3, { x: p.x - cx, y: 0 }), textWidth(label, NAME_PX), NAME_PX, taken, { within: page, below: 0 });
    if (spot) names.push({ id: d.id, label, x: spot[0], y: spot[1], anchor: spot[2] });
  }

  // 关系名的带子 + 下面的知识点
  const order = [...outs].sort((a, b) => (pos.get(a.me)?.x ?? 0) - (pos.get(b.me)?.x ?? 0));
  const treeBottom = cy + R * k + 14;
  const labelY = (n: number) => treeBottom + 18 + n * LABEL_H;
  const chipsTop = labelY(order.length) + 30;
  const rows = Math.ceil(order.length / COLS);
  const links: ClusterLink[] = [];
  order.forEach((o, n) => {
    const a = pos.get(o.me);
    if (!a) return;
    const row = Math.floor(n / COLS);
    const inRow = row < rows - 1 ? COLS : order.length - row * COLS;
    const j = n - row * COLS;
    const gaps = row > 0 && inRow < COLS;
    const x = gaps ? (W * (j + 1)) / COLS : (W * (j + 0.5)) / inRow;
    const y = chipsTop + row * ROW_H;
    const cellW = gaps ? W / COLS : W / inRow;
    const ly = labelY(n);

    const label = o.r.label ?? "";
    const lw = textWidth(label, LABEL_PX) + 14;
    const lx = Math.min(W - lw / 2, Math.max(lw / 2, (a.x + x) / 2));
    const by = y - 16; // 线停在知识点胶囊的上边
    const path = `M${a.x},${a.y} C${a.x},${(a.y + ly) / 2} ${lx},${(a.y + ly) / 2} ${lx},${ly} C${lx},${(ly + by) / 2} ${x},${(ly + by) / 2} ${x},${by}`;

    const other = concept.get(o.other);
    const otherArea = other?.community ?? 0;
    const chip = truncate(other?.name ?? "", cellW - 28, CHIP_PX);
    links.push({
      ...o,
      path,
      label,
      lx,
      ly,
      lw,
      x,
      y,
      cellW,
      chip,
      chipW: Math.min(cellW - 8, textWidth(chip, CHIP_PX) + 20),
      otherArea,
      areaName: truncate(graph.communities.find((c) => c.id === otherArea)?.title ?? "", cellW - 8, AREA_PX),
    });
  });

  return { pos, names, links, height: chipsTop + rows * ROW_H + bottomPad };
}
