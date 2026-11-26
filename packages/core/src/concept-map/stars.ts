/**
 * 图模式的全图: 星团 (设计见 docs/ideas/rag/concept-map-v2.md). 纯函数, 坐标中心在 (0, 0).
 *
 * 每个知识点一个点, 一个领域一团. 每一团排成「放射树」:
 *   最核心的知识点 (团里关系最多的) 在团中心, 和它有关系的排第一圈, 再往外第二圈……
 *   团里只画树上的线 (每个点连向把它带进来的那个点), 所以线不交叉; 团里别的关系在全图不画 (领域视图里都看得到).
 *   和团里谁都没关系的点: 不进树, 小一点、淡一点, 紧贴着树外面围一圈 (次要的知识点).
 *   第一圈按「有跨团联系的点朝向对方那一团」排序、整团转到最合适的角度: 跨团的紫线从团的外侧出去, 不穿过整团.
 * 各团的中心沿椭圆排一圈 (有联系的团挨着), 再互相推开到不重叠. 全部是确定的计算 (没有随机), 每次打开都画得一样.
 *
 *   ringOrder   团在圈上的顺序
 *   growTree    一团: 放射树 + 外圈的孤点 (团内的相对坐标)
 *   pushApart   团中心互相推开到不重叠
 */

import { type Pt, type Rect } from "./geometry";
import { areaOf, drawn, type Graph, type Relation, type Size, weight as weightOf } from "./model";

/** 一个知识点的点: (x, y) 是全图里的位置, (cx, cy) 是它那一团的中心 (领域视图里按团内的相对位置放大) */
export type Dot = { id: string; area: number; x: number; y: number; r: number; cx: number; cy: number; loose?: boolean };

export type Stars = {
  dots: Dot[];
  /** 每一团的范围 (留出边距和团名的位置): 全图时它就是这个领域的「卡片」, 点进去时从这里展开成真的卡片 */
  clusters: Map<number, Rect>;
  /** 团里的树: [父, 子] */
  tree: [string, string][];
};

export function starLayout(graph: Graph, avail: Size): Stars {
  const areas = [...graph.communities].sort((a, b) => a.id - b.id);
  const area = areaOf(graph);
  const weight = new Map(graph.concepts.map((c) => [c.id, weightOf(c)]));
  const cross = graph.relations.filter((r) => drawn(r, area));

  // 团中心的大致位置 (椭圆上): 先用它算「朝向对方那一团」的方向
  const order = ringOrder(areas.map((a) => a.id), cross, area);
  const rx = Math.max(240, avail.w / 2 - 170);
  const ry = Math.max(150, avail.h / 2 - 120);
  const n = Math.max(areas.length, 1);
  const center = new Map(
    order.map((id, i) => {
      const t = -Math.PI / 2 + (2 * Math.PI * i) / n;
      return [id, { x: Math.cos(t) * rx, y: Math.sin(t) * ry }];
    }),
  );

  const dots: Dot[] = [];
  const tree: [string, string][] = [];
  const size = new Map<number, number>(); // 每团的半径
  for (const a of areas) {
    const ids = graph.concepts
      .filter((c) => c.community === a.id && !c.hub)
      .map((c) => c.id)
      .sort((x, y) => (weight.get(y) ?? 0) - (weight.get(x) ?? 0) || x.localeCompare(y));
    if (!ids.length) continue;
    const grown = growTree(a.id, ids, { graph, area, weight, cross, center });
    dots.push(...grown.dots);
    tree.push(...grown.tree);
    size.set(a.id, grown.radius);
  }

  const ctr = pushApart(new Map([...center].filter(([id]) => size.has(id))), size);
  for (const d of dots) {
    const c = ctr.get(d.area)!;
    d.x += c.x;
    d.y += c.y;
    d.cx = c.x;
    d.cy = c.y;
  }
  const clusters = new Map<number, Rect>();
  for (const [id, c] of ctr) {
    const R = size.get(id)!;
    clusters.set(id, { x: c.x - R - 14, y: c.y - R - 40, w: 2 * R + 28, h: 2 * R + 54 });
  }
  return { dots, clusters, tree };
}

/** 点的半径: 越重要越大 */
const dotRadius = (weight: number) => 3.5 + Math.min(7, Math.sqrt(weight) * 1.4);

/**
 * 团在圈上的顺序: 有联系的团挨在一起 (联系条数 × 圈上隔几个位置, 总和最小), 紫线就不用横穿整张图.
 * 团不多, 第一个固定, 其余的排法全试一遍 (8 个团 5040 种); 再多就按原顺序.
 */
export function ringOrder(ids: number[], cross: Relation[], area: Map<string, number>) {
  const w = new Map<string, number>();
  const pairKey = (x: number, y: number) => [x, y].sort((p, q) => p - q).join("-");
  for (const r of cross) {
    const k = pairKey(area.get(r.source)!, area.get(r.target)!);
    w.set(k, (w.get(k) ?? 0) + 1);
  }
  const cost = (order: number[]) => {
    let c = 0;
    order.forEach((x, i) =>
      order.forEach((y, j) => {
        if (i < j) c += (w.get(pairKey(x, y)) ?? 0) * Math.min(j - i, order.length - (j - i));
      }),
    );
    return c;
  };
  let order = ids;
  if (ids.length <= 8 && w.size) {
    let bestCost = cost(ids);
    const permute = (rest: number[], acc: number[]) => {
      if (!rest.length) {
        const c = cost(acc);
        if (c < bestCost) {
          bestCost = c;
          order = acc;
        }
        return;
      }
      rest.forEach((x, i) => permute([...rest.slice(0, i), ...rest.slice(i + 1)], [...acc, x]));
    };
    permute(ids.slice(1), [ids[0]]);
  }
  return order;
}

type TreeInput = {
  graph: Graph;
  area: Map<string, number>;
  weight: Map<string, number>;
  cross: Relation[];
  /** 各团中心的大致位置 (算「朝向对方那一团」的方向) */
  center: Map<number, Pt>;
};

/** 一团的放射树 (坐标相对团中心): 点、树上的线、整团的半径 */
function growTree(areaId: number, ids: string[], { graph, area, weight, cross, center }: TreeInput) {
  const w = (id: string) => weight.get(id) ?? 0;
  const inArea = new Set(ids);
  const adj = new Map(ids.map((id) => [id, [] as string[]]));
  for (const r of graph.relations)
    if (inArea.has(r.source) && inArea.has(r.target) && r.source !== r.target) {
      adj.get(r.source)!.push(r.target);
      adj.get(r.target)!.push(r.source);
    }

  // 从最核心的点出发, 按层 (BFS) 长成一棵树
  const root = [...ids].sort((x, y) => adj.get(y)!.length - adj.get(x)!.length || w(y) - w(x))[0];
  const parent = new Map<string, string | null>([[root, null]]);
  const children = new Map<string, string[]>(ids.map((id) => [id, []]));
  const depth = new Map([[root, 0]]);
  const tree: [string, string][] = [];
  const queue = [root];
  while (queue.length) {
    const u = queue.shift()!;
    for (const v of adj.get(u)!.sort((x, y) => w(y) - w(x))) {
      if (parent.has(v)) continue;
      parent.set(v, u);
      depth.set(v, depth.get(u)! + 1);
      children.get(u)!.push(v);
      tree.push([u, v]);
      queue.push(v);
    }
  }
  // 和团里谁都没关系的点: 有跨团联系的 → 挂在中心下面 (进第一圈, 排在朝向对方团的那边; 不画这条线, 它不是真的关系);
  // 其余的不进树 (进树会按份额占掉一大段角度, 把树挤成一小撮), 最后贴着树围一圈
  const crossIds = new Set(cross.flatMap((r) => [r.source, r.target]));
  for (const id of ids)
    if (!parent.has(id) && crossIds.has(id)) {
      parent.set(id, root);
      depth.set(id, 1);
      children.get(root)!.push(id);
    }
  const loose = ids.filter((id) => !parent.has(id));

  // 每个子树想朝哪个方向: 子树里有跨团联系的点 → 朝对方团的方向 (取平均)
  const o = center.get(areaId)!;
  const want = (id: string): number | null => {
    let x = 0,
      y = 0;
    const walk = (u: string) => {
      for (const r of cross) {
        const other = r.source === u ? r.target : r.target === u ? r.source : null;
        const t = other ? center.get(area.get(other)!) : undefined;
        if (t) {
          const d = Math.hypot(t.x - o.x, t.y - o.y) || 1;
          x += (t.x - o.x) / d;
          y += (t.y - o.y) / d;
        }
      }
      children.get(u)!.forEach(walk);
    };
    walk(id);
    return x || y ? Math.atan2(y, x) : null;
  };
  const leaves = (u: string): number => (children.get(u)!.length ? children.get(u)!.reduce((s, v) => s + leaves(v), 0) : 1);

  // 第一圈的子树: 有方向的按方向排, 没方向的插在后面; 再整体转一个角度, 让有方向的子树尽量对准自己的方向
  const first = children.get(root)!.map((id) => ({ id, want: want(id), share: leaves(id) }));
  first.sort((p, q) => (p.want === null ? 1 : 0) - (q.want === null ? 1 : 0) || (p.want ?? 0) - (q.want ?? 0));
  const total = first.reduce((s, f) => s + f.share, 0) || 1;
  let acc = 0;
  const mid = first.map((f) => {
    const m = ((acc + f.share / 2) / total) * 2 * Math.PI;
    acc += f.share;
    return m;
  });
  let best = 0,
    bestCost = Infinity;
  for (let k = 0; k < 72; k++) {
    const rot = (k / 72) * 2 * Math.PI;
    const cost = first.reduce((c, f, i) => (f.want === null ? c : c + (1 - Math.cos(mid[i] + rot - f.want))), 0);
    if (cost < bestCost) {
      bestCost = cost;
      best = rot;
    }
  }

  // 每一圈的半径: 够放下这一圈的点 (点之间至少 22px), 圈与圈至少隔 34px
  const ringCount = new Map<number, number>();
  for (const d of depth.values()) ringCount.set(d, (ringCount.get(d) ?? 0) + 1);
  const ringR = new Map<number, number>([[0, 0]]);
  for (let d = 1; d <= Math.max(...depth.values()); d++) ringR.set(d, Math.max(ringR.get(d - 1)! + 34, ((ringCount.get(d) ?? 0) * 22) / (2 * Math.PI)));

  // 放点: 每个子树分到一段角度 (按它的叶子数), 点放在这段的中间
  const pos = new Map<string, Pt>([[root, { x: 0, y: 0 }]]);
  const at = (id: string, ang: number) => {
    const r = ringR.get(depth.get(id)!)!;
    pos.set(id, { x: Math.cos(ang) * r, y: Math.sin(ang) * r });
  };
  const lay = (u: string, from: number, to: number) => {
    const kids = children.get(u)!;
    const sum = kids.reduce((s, v) => s + leaves(v), 0) || 1;
    let t = from;
    for (const v of kids) {
      const span = ((to - from) * leaves(v)) / sum;
      at(v, t + span / 2);
      lay(v, t, t + span);
      t += span;
    }
  };
  // 第一圈按上面排好的顺序和转角
  let t0 = best;
  for (const f of first) {
    const span = (f.share / total) * 2 * Math.PI;
    at(f.id, t0 + span / 2);
    lay(f.id, t0, t0 + span);
    t0 += span;
  }

  const dots: Dot[] = [];
  const treeIds = ids.filter((id) => pos.has(id));
  const treeR = Math.max(0, ...treeIds.map((id) => Math.hypot(pos.get(id)!.x, pos.get(id)!.y) + dotRadius(w(id))));
  for (const id of treeIds) dots.push({ id, area: areaId, x: pos.get(id)!.x, y: pos.get(id)!.y, r: dotRadius(w(id)), cx: 0, cy: 0 });
  // 孤立的点: 小一点、淡一点, 紧贴着树外面均匀围一圈 (点之间 13px)
  const haloR = loose.length ? Math.max(treeR + 14, (loose.length * 13) / (2 * Math.PI)) : 0;
  loose.forEach((id, i) => {
    const ang = best + (i / loose.length) * 2 * Math.PI;
    dots.push({ id, area: areaId, x: Math.cos(ang) * haloR, y: Math.sin(ang) * haloR, r: 3, cx: 0, cy: 0, loose: true });
  });
  return { dots, tree, radius: Math.max(treeR, haloR + 3) };
}

/** 团中心: 从椭圆上的位置出发, 互相推开到不重叠 (团之间留 70px 给团名和紫线) */
function pushApart(start: Map<number, Pt>, size: Map<number, number>) {
  const ctr = new Map([...start].map(([id, p]) => [id, { ...p }]));
  for (let it = 0; it < 200; it++) {
    let movedAny = false;
    for (const [i, p] of ctr)
      for (const [j, q] of ctr) {
        if (i >= j) continue;
        const dx = q.x - p.x,
          dy = q.y - p.y;
        const d = Math.hypot(dx, dy) || 1;
        const need = size.get(i)! + size.get(j)! + 70;
        if (d < need) {
          const f = ((need - d) / d) * 0.5;
          p.x -= dx * f;
          p.y -= dy * f;
          q.x += dx * f;
          q.y += dy * f;
          movedAny = true;
        }
      }
    if (!movedAny) break;
  }
  return ctr;
}
