/**
 * 图模式里点旁边的名字放在哪 (纯函数): 互不重叠, 不压在点上. 按顺序试几个位置, 第一个空着的就用.
 *   全图       每团最重要的三个 + 悬停的那个 (放不下的不标, 悬停时才看得到)
 *   领域视图   每个点都标: 这一团的沿半径朝外 (放不下就换个方向), 邻居的在点的右边
 */

import { overlaps, type Rect, textWidth, type Graph, weight, type Stars } from "@askfolio/core/concept-map";
import type { StarArea } from "./zoom";

type Anchor = "start" | "end" | "middle";
type Spot = [x: number, y: number, anchor: Anchor];
export type Name = { id: string; name: string; x: number; y: number; anchor: Anchor };

/** 名字的文字框 (textAnchor 决定 x 是左边、右边还是中间) */
function labelBox([x, y, anchor]: Spot, w: number, f: number): Rect {
  return { x: anchor === "start" ? x : anchor === "end" ? x - w : x - w / 2, y: y - f, w, h: f + 4 };
}

/** 依次试 spots, 第一个和 taken 都不重叠的就用 (force = 不管重不重叠都用第一个); 用了就记进 taken */
function firstFree(spots: Spot[], w: number, f: number, taken: Rect[], force: boolean): Spot | null {
  for (const spot of spots) {
    const box = labelBox(spot, w, f);
    if (force || !taken.some((o) => overlaps(box, o))) {
      taken.push(box);
      return spot;
    }
  }
  return null;
}

export function overviewNames(graph: Graph, stars: Stars, hover: string | null): (Name & { hover: boolean })[] {
  const concept = new Map(graph.concepts.map((c) => [c.id, c]));
  const w = (id: string) => weight(concept.get(id)!);
  const top = [...new Set(stars.dots.map((d) => d.area))].flatMap((a) =>
    stars.dots
      .filter((d) => d.area === a)
      .sort((x, y) => w(y.id) - w(x.id))
      .slice(0, 3),
  );
  const hovered = hover ? stars.dots.find((d) => d.id === hover) : undefined;
  const want = hovered ? [hovered, ...top.filter((d) => d.id !== hover)] : top;
  // 已经占了的地方: 团名、每个点
  const taken: Rect[] = [
    ...[...stars.clusters.values()].map((c) => ({ x: c.x + c.w / 2 - 80, y: c.y + 6, w: 160, h: 24 })),
    ...stars.dots.map((d) => ({ x: d.x - d.r - 1, y: d.y - d.r - 1, w: 2 * d.r + 2, h: 2 * d.r + 2 })),
  ];
  const out: (Name & { hover: boolean })[] = [];
  for (const d of want) {
    const name = concept.get(d.id)!.name;
    const isHover = d.id === hover;
    const f = isHover ? 12.5 : 11.5;
    const gap = d.r + 4;
    const spots: Spot[] = [
      [d.x + gap, d.y + 4, "start"],
      [d.x - gap, d.y + 4, "end"],
      [d.x, d.y - gap - 2, "middle"],
      [d.x, d.y + gap + f, "middle"],
    ];
    const spot = firstFree(spots, textWidth(name, f) + 4, f, taken, isHover);
    if (spot) out.push({ id: d.id, name, x: spot[0], y: spot[1], anchor: spot[2], hover: isHover });
  }
  return out;
}

/** strong = 团中心那个点 (字大一点); loose = 团里没关系的点 (字淡一点) */
export function areaViewNames(graph: Graph, zoom: StarArea, stars: Stars): (Name & { strong: boolean; loose: boolean })[] {
  const concept = new Map(graph.concepts.map((c) => [c.id, c]));
  const taken: Rect[] = [...zoom.pos.values()].map((p) => ({ x: p.x - p.r - 1, y: p.y - p.r - 1, w: 2 * p.r + 2, h: 2 * p.r + 2 }));
  const order = [...zoom.pos.entries()].sort((a, b) => b[1].r - a[1].r);
  const out: (Name & { strong: boolean; loose: boolean })[] = [];
  for (const [id, p] of order) {
    const c = concept.get(id);
    if (!c) continue;
    const loose = stars.dots.find((d) => d.id === id)?.loose ?? false;
    const strong = p.side === "focus" && Math.hypot(p.x, p.y) < 1;
    const f = strong ? 13 : loose ? 11.5 : 12.5;
    const g = p.r + 5;
    const spots: Spot[] =
      p.side === "neighbor"
        ? [[p.x + g + 2, p.y + 4, "start"]]
        : strong
          ? [
              [p.x, p.y - g - 3, "middle"],
              [p.x, p.y + g + f, "middle"],
            ]
          : [
              [p.x + Math.cos(p.angle) * g, p.y + Math.sin(p.angle) * g + 4, Math.cos(p.angle) >= 0 ? "start" : "end"],
              [p.x + g, p.y + 4, "start"],
              [p.x - g, p.y + 4, "end"],
              [p.x, p.y - g - 2, "middle"],
              [p.x, p.y + g + f, "middle"],
            ];
    const spot = firstFree(spots, textWidth(c.name, f) + 4, f, taken, p.side === "neighbor" || strong);
    if (spot) out.push({ id, name: c.name, x: spot[0], y: spot[1], anchor: spot[2], strong, loose });
  }
  return out;
}
