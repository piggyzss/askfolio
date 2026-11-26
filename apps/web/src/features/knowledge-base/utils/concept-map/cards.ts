/**
 * 卡片的排版 (纯函数, 中心在 (0, 0), 单位是像素; 镜头再把它放进容器). 设计见 docs/ideas/rag/concept-map-v2.md.
 *
 *   全图     图模式: 每一团点的范围当成透明的「卡片」(clusterBoxes, 只用来点和做过渡);
 *            卡片模式: 领域卡片围成一圈 (cardRing), 领域之间合成一条 L 形折线 (几条: core 的 areaLinks; 线: ringLink)
 *   领域视图 卡片模式 (cardAreaView): 这个领域在中间, 有联系的邻居排成一列放在旁边; 连线是横竖折线 (cardLinkRoutes)
 *            其余领域 role = hidden (留在原方向的远处, 透明): 切回全图时从那里飞回来
 */

import { centerOf, type Pt, type Rect, textWidth, wrap, areaOf, type Concept, drawn, type Graph, type Size, weight } from "@askfolio/core/concept-map";

export const PAD = 16; // 卡片内边距
export const CHIP_H = 28; // 知识点标签的高
const ROW = 36; // 标签一行的高 (行与行之间留 8px)
const NB_W = 250; // 领域视图里邻居卡片的宽
const OV_W = 200; // 卡片模式的全图里, 领域卡片的宽
const GAP = 120; // 领域视图里中间卡片和邻居之间留给连线和关系名的空

/** 知识点标签 (位置相对卡片); more = 「+N」(其余 N 个, 点了进入那个领域) */
export type Chip = { id: string; name: string; docs: number[]; x: number; y: number; w: number; more?: number };
export type Role = "overview" | "focus" | "neighbor" | "hidden";
export type Box = Rect & { area: number; title: string; role: Role; lines: string[]; chips: Chip[] };
type ChipItem = Omit<Chip, "x" | "y">;

/** 标签从左到右排, 放不下换行; 返回标签和卡片高 */
export function chipsIn(items: ChipItem[], width: number, top: number) {
  const chips: Chip[] = [];
  let x = PAD;
  let row = 0;
  for (const c of items) {
    if (x + c.w > width - PAD && x > PAD) {
      row += 1;
      x = PAD;
    }
    chips.push({ ...c, x, y: top + row * ROW });
    x += c.w + 8;
  }
  return { chips, h: top + (items.length ? (row + 1) * ROW : 0) + 10 };
}

/** 先每行一个 (有联系的知识点, 贴左边 side = -1 或右边 side = 1), 再把其余的从左到右排 */
export function stacked(solo: { item: ChipItem; side: 1 | -1 }[], rest: ChipItem[], width: number, top: number) {
  const chips: Chip[] = solo.map(({ item, side }, k) => ({ ...item, x: side > 0 ? width - PAD - item.w : PAD, y: top + k * ROW }));
  const after = chipsIn(rest, width, top + solo.length * ROW);
  return { chips: [...chips, ...after.chips], h: rest.length ? after.h : top + solo.length * ROW + 10 };
}

function chipOf(c: Concept, docIndex: Map<string, number>): ChipItem {
  const name = c.name.length > 24 ? `${c.name.slice(0, 23)}…` : c.name;
  const docs = [...new Set(c.mentions.map((m) => docIndex.get(m.doc_id)).filter((d): d is number => d !== undefined))];
  return { id: c.id, name, docs, w: textWidth(name, 12.5) + 24 + docs.length * 6 };
}

/** 一个领域的知识点 (不含主干) */
const membersOf = (graph: Graph, id: number) => graph.concepts.filter((c) => c.community === id && !c.hub);

/** 一个领域的知识点出现在哪几份文档 (文档的序号, 从小到大) */
export function docsOf(graph: Graph, docIndex: Map<string, number>, id: number) {
  return [...new Set(membersOf(graph, id).flatMap((c) => c.mentions.map((m) => docIndex.get(m.doc_id))).filter((d): d is number => d !== undefined))].sort((a, b) => a - b);
}

/** 图模式的全图: 每一团点的范围 (透明, 用来点一团、显示团名; 进入时从这里展开) */
export function clusterBoxes(graph: Graph, clusters: Map<number, Rect>) {
  return new Map(
    [...clusters].map(([id, c]): [number, Box] => {
      const title = graph.communities.find((a) => a.id === id)?.title ?? "";
      return [id, { area: id, title, role: "overview", ...c, lines: [title], chips: [] }];
    }),
  );
}

/** 卡片模式的全图: 各个领域一张小卡片围成一圈 (领域名 + 几个知识点 + 来自哪几份文档). 顺序和星团一样 (有联系的团挨着) */
export function cardRing(graph: Graph, avail: Size, clusters: Map<number, Rect>) {
  const areas = [...graph.communities].filter((a) => clusters.has(a.id));
  // 按星团里各团中心的角度排 (星团已经把有联系的团排在一起)
  const angle = (id: number) => {
    const c = centerOf(clusters.get(id)!);
    return Math.atan2(c.y, c.x);
  };
  areas.sort((a, b) => angle(a.id) - angle(b.id));
  const n = Math.max(areas.length, 1);
  const cards = areas.map((a) => {
    const lines = wrap(a.title, OV_W - 30 - PAD, 15);
    return { a, lines, h: lines.length * 20 + 66 };
  });
  const maxH = Math.max(...cards.map((c) => c.h), 90);
  const rx = Math.max(260, avail.w / 2 - OV_W / 2 - 28);
  const ry = Math.max(170, avail.h / 2 - maxH / 2 - 28);
  const start = areas.length ? angle(areas[0].id) : 0;
  const boxes = new Map<number, Box>();
  cards.forEach(({ a, lines, h }, i) => {
    const t = start + (2 * Math.PI * i) / n;
    boxes.set(a.id, { area: a.id, title: a.title, role: "overview", x: Math.cos(t) * rx - OV_W / 2, y: Math.sin(t) * ry - h / 2, w: OV_W, h, lines, chips: [] });
  });
  return boxes;
}

/**
 * 全图里两张领域卡片之间的线: 横竖折一次 (L 形), 拐角放在离中心远的那一边, 线沿着圈外走, 不穿过中间的主题;
 * 两张卡片几乎上下 / 左右对齐时就是一条直线. 从卡片中心出发 (卡片盖在线上面, 看到的是从边上出来).
 * 数字 (几条联系) 放在长的那一段的中间.
 */
export function ringLink(a: Rect, b: Rect) {
  const ca = centerOf(a),
    cb = centerOf(b);
  const corner = [{ x: cb.x, y: ca.y }, { x: ca.x, y: cb.y }].sort((p, q) => Math.hypot(q.x, q.y) - Math.hypot(p.x, p.y))[0];
  const long = Math.hypot(corner.x - ca.x, corner.y - ca.y) > Math.hypot(cb.x - corner.x, cb.y - corner.y);
  const label = long ? { x: (ca.x + corner.x) / 2, y: (ca.y + corner.y) / 2 } : { x: (cb.x + corner.x) / 2, y: (cb.y + corner.y) / 2 };
  return { pts: [ca, corner, cb], label };
}

/**
 * 卡片模式的领域视图: 选中的领域在中间, 全部知识点展开; 和它有联系的领域排成一列放在旁边
 * (邻居不多时都放一侧, 多了左右各一列; 左右按全图里它们在哪一边定, 上下按全图里的高低排: 方向感还在, 连线又短又不穿过中间的卡片).
 * 邻居卡片里只放参与联系的知识点, 其余收成「+N」.
 * 有联系的知识点每个单占一行, 贴着朝对方的那条边 (连线从侧边横着出去, 不压别的标签、不和别的线挤在一条缝里);
 * 没联系的照常从左到右排在下面. 顺序跟着对面排: 线基本平行, 少交叉.
 * focus = null (全图) 时原样返回 overview.
 */
export function cardAreaView(graph: Graph, docIndex: Map<string, number>, focus: number | null, avail: Size, overview: Map<number, Box>) {
  if (focus === null) return overview;
  const areas = [...graph.communities].sort((a, b) => a.id - b.id).filter((a) => overview.has(a.id));
  const fa = areas.find((a) => a.id === focus);
  if (!fa) return overview;
  const area = areaOf(graph);
  const members = (id: number) => membersOf(graph, id);
  const boxes = new Map<number, Box>();
  const links = graph.relations.filter((r) => drawn(r, area) && (area.get(r.source) === focus || area.get(r.target) === focus));
  const linkedIds = new Set(links.flatMap((r) => [r.source, r.target]));
  const other = (id: string) => links.flatMap((r) => (r.source === id ? [r.target] : r.target === id ? [r.source] : []));
  const partners = (id: string) => other(id).filter((o) => area.get(o) !== focus);

  // 邻居: 和它有联系的领域, 分到左右两列
  const from = centerOf(overview.get(focus)!);
  const nbs = areas
    .filter((a) => a.id !== focus && members(a.id).some((c) => linkedIds.has(c.id)))
    .map((a) => {
      const to = centerOf(overview.get(a.id)!);
      return { a, dx: to.x - from.x, dy: to.y - from.y };
    });
  const leftFirst = nbs.filter((x) => x.dx < 0).length >= nbs.length / 2;
  let left = nbs.filter((x) => (x.dx < 0) === leftFirst || x.dx === 0);
  let right = nbs.filter((x) => !left.includes(x));
  if (nbs.length <= 3) {
    left = leftFirst ? nbs : [];
    right = leftFirst ? [] : nbs;
  }
  const byHeight = (list: typeof nbs) => [...list].sort((p, q) => p.dy - q.dy);
  const colOf = new Map<number, { side: 1 | -1; rank: number }>();
  for (const [list, side] of [[left, -1], [right, 1]] as const) byHeight(list).forEach((x, k) => colOf.set(x.a.id, { side, rank: k }));

  // 中间的卡片
  const sides = (left.length ? 1 : 0) + (right.length ? 1 : 0);
  const fw = Math.min(540, Math.max(340, avail.w - sides * (NB_W + GAP) - 48));
  const fLines = wrap(fa.title, fw - 36 - PAD, 16, 2);
  const fLinked = members(focus)
    .filter((c) => linkedIds.has(c.id))
    .map((c) => {
      const cols = partners(c.id).map((o) => colOf.get(area.get(o)!)).filter((x) => x !== undefined);
      const side: 1 | -1 = cols.filter((x) => x.side > 0).length > cols.length / 2 ? 1 : -1;
      return { c, side, rank: Math.min(...cols.map((x) => x.rank), 99) };
    })
    .sort((p, q) => p.rank - q.rank || weight(q.c) - weight(p.c));
  const fRest = members(focus).filter((c) => !linkedIds.has(c.id)).sort((x, y) => weight(y) - weight(x));
  const fc = stacked(fLinked.map((x) => ({ item: chipOf(x.c, docIndex), side: x.side })), fRest.map((c) => chipOf(c, docIndex)), fw, 18 + fLines.length * 21 + 10);
  const center: Box = { area: focus, title: fa.title, role: "focus", x: -fw / 2, y: -fc.h / 2, w: fw, h: fc.h, lines: fLines, chips: fc.chips };
  boxes.set(focus, center);
  const rowOf = new Map(fc.chips.map((c) => [c.id, c.y]));

  // 一列邻居
  const column = (list: typeof nbs, x: number) => {
    const toward: 1 | -1 = x < center.x ? 1 : -1;
    // 邻居的知识点按连着的那个中间知识点的高低排
    const at = (id: string) => Math.min(...other(id).map((o) => rowOf.get(o) ?? 1e9));
    const built = byHeight(list).map(({ a }): Box => {
      const all = members(a.id);
      const shown = all.filter((c) => linkedIds.has(c.id)).sort((p, q) => at(p.id) - at(q.id) || weight(q) - weight(p));
      const lines = wrap(a.title, NB_W - 36 - PAD, 14, 2);
      const more = all.length - shown.length;
      const rest = more > 0 ? [{ id: `more:${a.id}`, name: `+${more}`, docs: [], w: textWidth(`+${more}`, 12.5) + 24, more }] : [];
      const nc = stacked(shown.map((c) => ({ item: chipOf(c, docIndex), side: toward })), rest, NB_W, 16 + lines.length * 19 + 10);
      return { area: a.id, title: a.title, role: "neighbor", x, y: 0, w: NB_W, h: nc.h, lines, chips: nc.chips };
    });
    const total = built.reduce((h, b) => h + b.h, 0) + 20 * Math.max(0, built.length - 1);
    // 和中间卡片上方 (有联系的知识点在那) 对齐; 比中间卡片高就整列居中
    let y = total > center.h ? -total / 2 : center.y;
    for (const b of built) {
      b.y = y;
      y += b.h + 20;
      boxes.set(b.area, b);
    }
  };
  column(left, center.x - GAP - NB_W);
  column(right, center.x + fw + GAP);

  // 不相关的领域: 沿全图里的方向退到远处, 透明
  for (const a of areas) {
    if (boxes.has(a.id)) continue;
    const ovBox = overview.get(a.id)!;
    const to = centerOf(ovBox);
    boxes.set(a.id, { ...ovBox, role: "hidden", x: to.x * 2.2 - ovBox.w / 2, y: to.y * 2.2 - ovBox.h / 2 });
  }
  return boxes;
}

/** 领域视图里每个标签在哪张卡片上 */
export function chipIndex(boxes: Map<number, Box>) {
  const m = new Map<string, { box: Box; chip: Chip }>();
  for (const box of boxes.values()) if (box.role === "focus" || box.role === "neighbor") for (const chip of box.chips) m.set(chip.id, { box, chip });
  return m;
}

/** 标签的中心 (布局坐标) */
export const chipCenter = ({ box, chip }: { box: Box; chip: Chip }): Pt => ({ x: box.x + chip.x + chip.w / 2, y: box.y + chip.y + CHIP_H / 2 });

/** 一条联系的折线: pts 从 source 到 target; lane 是中间那段竖线 (关系名先放在它上面) */
export type Route = { pts: Pt[]; lane: Pt[] };

/**
 * 卡片模式领域视图的连线: 只走横竖两个方向 (画的时候拐角是圆的). 每条联系 (relations 的下标) → 折线.
 *   标签 → 卡片边: 有联系的标签单占一行、贴着朝对方的那条边 (见 cardAreaView), 从侧边直接横着出去;
 *            万一这一行朝对方那头还有别的标签, 就先往上走到行与行之间的空隙再出去 (不压别的标签)
 *   卡片边 → 卡片边: 中间卡片和邻居之间的空白里, 每条线有自己的一条竖道; 竖道的左右顺序挑交叉最少的
 * 只画和中间领域有关的; 两个邻居之间的联系进那个邻居的领域视图再看.
 */
export function cardLinkRoutes(graph: Graph, boxes: Map<number, Box>, focus: number | null) {
  const out = new Map<number, Route>();
  const center = focus === null ? undefined : boxes.get(focus);
  if (!center || center.role !== "focus") return out;
  const area = areaOf(graph);
  const chips = chipIndex(boxes);
  // 一头: 从标签出发, 到卡片朝 dir 那条边上为止
  const port = (id: string, dir: 1 | -1): Pt[] => {
    const { box, chip } = chips.get(id)!;
    const x = box.x + chip.x,
      y = box.y + chip.y;
    const edgeX = dir > 0 ? box.x + box.w : box.x;
    const last = box.chips.every((c) => c.y !== chip.y || (dir > 0 ? c.x <= chip.x : c.x >= chip.x));
    if (last) {
      const cy = y + CHIP_H / 2;
      return [{ x: dir > 0 ? x + chip.w : x, y: cy }, { x: edgeX, y: cy }];
    }
    const cx = x + chip.w / 2,
      gy = y - (ROW - CHIP_H) / 2;
    return [{ x: cx, y }, { x: cx, y: gy }, { x: edgeX, y: gy }];
  };
  type Leg = { i: number; f: Pt[]; n: Pt[]; focusIsSource: boolean };
  const sides: Record<"l" | "r", Leg[]> = { l: [], r: [] };
  graph.relations.forEach((r, i) => {
    if (!drawn(r, area) || (area.get(r.source) !== focus && area.get(r.target) !== focus)) return;
    const focusIsSource = area.get(r.source) === focus;
    const [fid, nid] = focusIsSource ? [r.source, r.target] : [r.target, r.source];
    const nb = chips.get(nid);
    if (!chips.get(fid) || !nb) return;
    const dir = nb.box.x > center.x ? 1 : -1;
    sides[dir > 0 ? "r" : "l"].push({ i, f: port(fid, dir), n: port(nid, dir > 0 ? -1 : 1), focusIsSource });
  });
  const end = (pts: Pt[]) => pts[pts.length - 1];
  for (const legs of Object.values(sides)) {
    if (!legs.length) continue;
    const fx = end(legs[0].f).x;
    const nx = end(legs[0].n).x;
    // 竖道均匀分在空白的中间 60% 里
    const laneX = (k: number) => fx + (nx - fx) * (legs.length === 1 ? 0.5 : 0.2 + (0.6 * k) / (legs.length - 1));
    const yf = (l: Leg) => end(l.f).y;
    const yn = (l: Leg) => end(l.n).y;
    // 两条线 p (竖道更靠中间卡片) 和 q 交叉: q 在中间卡片这一侧的横段穿过 p 的竖段, 或 p 在邻居那一侧的横段穿过 q 的竖段
    const within = (y: number, a: number, b: number) => y > Math.min(a, b) && y < Math.max(a, b);
    const cross = (p: Leg, q: Leg) => Number(within(yf(q), yf(p), yn(p))) + Number(within(yn(p), yf(q), yn(q)));
    const cost = (order: Leg[]) => order.reduce((s, p, a) => s + order.slice(a + 1).reduce((t, q) => t + cross(p, q), 0), 0);
    let best = [...legs].sort((p, q) => yf(p) - yf(q));
    if (legs.length <= 6) {
      const perms = (xs: Leg[]): Leg[][] => (xs.length <= 1 ? [xs] : xs.flatMap((x, k) => perms([...xs.slice(0, k), ...xs.slice(k + 1)]).map((p) => [x, ...p])));
      for (const p of perms(legs)) if (cost(p) < cost(best)) best = p;
    }
    best.forEach((l, k) => {
      const x = laneX(k);
      const lane = [{ x, y: yf(l) }, { x, y: yn(l) }];
      const pts = [...l.f, ...lane, ...[...l.n].reverse()];
      out.set(l.i, { pts: l.focusIsSource ? pts : pts.reverse(), lane });
    });
  }
  return out;
}
