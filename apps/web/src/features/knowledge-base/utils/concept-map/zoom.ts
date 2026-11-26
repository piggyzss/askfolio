/**
 * 图模式的领域视图 (作者在两个稿子里选的 G1). 纯函数, 中心在 (0, 0).
 *
 * 这一团按全图里的放射树放大 (保留形状, 进出时点是连着动的), 转到「有跨团联系的点朝右」;
 * 和它有联系的领域排成一列放在右边: 团名 + 参与联系的那几个点 + 「其余 N 个 ›」(点了进入那一团).
 * 邻居里的点按它连着的那个点的高低排, 线不交叉.
 */

import { type Rect, textWidth, areaOf, drawn, type Graph, type Size, type Dot } from "@askfolio/core/concept-map";

const GAP_LINKS = 150; // 这一团和右边邻居那一列之间留给连线和关系名的空

/** 点在领域视图里的位置; angle = 从团中心看它在哪个方向 (名字朝外放) */
export type Placed = { x: number; y: number; r: number; side: "focus" | "neighbor"; angle: number };
/** 右边一列里一个邻居领域的标题; more = 没画出来的知识点个数, moreY =「其余 N 个」那一行的位置 */
export type Head = { area: number; title: string; x: number; y: number; more: number; moreY: number };

export type StarArea = {
  pos: Map<string, Placed>;
  heads: Head[];
  title: string;
  /** 这一团的半径 (团名放在它上面) */
  R: number;
  /** 点和名字的范围: 镜头据此放大到刚好装下 */
  bbox: Rect;
};

export function starAreaView(graph: Graph, dots: Dot[], focus: number, avail: Size): StarArea {
  const area = areaOf(graph);
  const cross = graph.relations.filter((r) => drawn(r, area) && (area.get(r.source) === focus) !== (area.get(r.target) === focus));
  const mine = dots.filter((d) => d.area === focus);
  const linkedMine = new Set(cross.flatMap((r) => [r.source, r.target]).filter((id) => area.get(id) === focus));

  // 转一个角度: 有跨团联系的点的平均方向转到正右 (邻居在右边)
  let vx = 0,
    vy = 0;
  for (const d of mine)
    if (linkedMine.has(d.id)) {
      const l = Math.hypot(d.x - d.cx, d.y - d.cy) || 1;
      vx += (d.x - d.cx) / l;
      vy += (d.y - d.cy) / l;
    }
  const rot = vx || vy ? -Math.atan2(vy, vx) : 0;
  // 放大倍数: 按可用的宽高定, 让「这一团 + 左边的名字 + 中间留给连线的空 + 右边邻居那一列」在 1 倍时就放得下 (字是正常大小);
  // 最多 2.6 倍 (再大点之间太空), 最少 1.4 倍 (再小名字挤在一起)
  const localR = Math.max(30, ...mine.map((d) => Math.hypot(d.x - d.cx, d.y - d.cy) + d.r));
  const S = Math.max(1.4, Math.min(2.6, (avail.w - 130 - GAP_LINKS - 190) / (2 * localR), (avail.h - 130) / (2 * localR)));
  const pos = new Map<string, Placed>();
  for (const d of mine) {
    const lx = d.x - d.cx,
      ly = d.y - d.cy;
    const x = (lx * Math.cos(rot) - ly * Math.sin(rot)) * S;
    const y = (lx * Math.sin(rot) + ly * Math.cos(rot)) * S;
    pos.set(d.id, { x, y, r: d.loose ? 4 : d.r * 1.3, side: "focus", angle: Math.atan2(y, x) });
  }
  const R = Math.max(60, ...[...pos.values()].map((p) => Math.hypot(p.x, p.y) + p.r));

  // 邻居: 按它们连着的我方点的平均高低排, 列里的点也按连着的点的高低排
  const partners = new Map<number, Map<string, number[]>>(); // 邻居领域 → 邻居的点 → 连着的我方点的 y
  for (const r of cross) {
    const [mineId, other] = area.get(r.source) === focus ? [r.source, r.target] : [r.target, r.source];
    const a = area.get(other)!;
    const y = pos.get(mineId)?.y ?? 0;
    const m = partners.get(a) ?? new Map<string, number[]>();
    m.set(other, [...(m.get(other) ?? []), y]);
    partners.set(a, m);
  }
  const avg = (xs: number[]) => xs.reduce((s, v) => s + v, 0) / xs.length;
  const blocks = [...partners.entries()]
    .map(([a, m]) => ({ a, ids: [...m.entries()].sort((p, q) => avg(p[1]) - avg(q[1])).map(([id]) => id), y: avg([...m.values()].flat()) }))
    .sort((p, q) => p.y - q.y);
  const colX = R + GAP_LINKS;
  const blockH = (k: number) => 40 + k * 34 + 22;
  const total = blocks.reduce((h, b) => h + blockH(b.ids.length), 0) + 26 * Math.max(0, blocks.length - 1);
  let y = -total / 2;
  const heads: Head[] = [];
  const size = new Map(graph.communities.map((c) => [c.id, c.size]));
  const titleOf = (id: number) => graph.communities.find((c) => c.id === id)?.title ?? "";
  for (const b of blocks) {
    b.ids.forEach((id, i) => {
      const d = dots.find((x) => x.id === id);
      pos.set(id, { x: colX, y: y + 40 + i * 34, r: Math.max(5, (d?.r ?? 5) * 1.1), side: "neighbor", angle: 0 });
    });
    heads.push({ area: b.a, title: titleOf(b.a), x: colX, y, more: (size.get(b.a) ?? 0) - b.ids.length, moreY: y + 40 + b.ids.length * 34 });
    y += blockH(b.ids.length) + 26;
  }

  // 范围按点和名字的实际位置算 (名字宽度按字数估)
  const nameOf = new Map(graph.concepts.map((c) => [c.id, c.name]));
  let x0 = Infinity,
    x1 = -Infinity,
    y0 = -R - 52,
    y1 = -Infinity;
  for (const [id, p] of pos) {
    const w = textWidth(nameOf.get(id) ?? "", 12.5) + p.r + 10;
    const right = p.side === "neighbor" || Math.cos(p.angle) >= 0;
    x0 = Math.min(x0, right ? p.x - p.r : p.x - w);
    x1 = Math.max(x1, right ? p.x + w : p.x + p.r);
    y0 = Math.min(y0, p.y - p.r - 18);
    y1 = Math.max(y1, p.y + p.r + 18);
  }
  for (const h of heads) {
    x1 = Math.max(x1, h.x + textWidth(h.title, 13) + 14);
    y0 = Math.min(y0, h.y - 6);
  }
  return { pos, heads, title: titleOf(focus), R, bbox: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } };
}
