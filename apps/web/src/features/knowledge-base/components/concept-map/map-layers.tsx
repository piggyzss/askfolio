"use client";

/**
 * 图谱画布 (knowledge-map.tsx) 里的一层层 SVG. 每层只管画, 位置都由 utils/concept-map/ 算好传进来.
 * 叠放顺序 (后画的在上面) 由 knowledge-map.tsx 决定.
 *
 *   StarLines      图模式全图: 团里的树 + 跨领域的联系
 *   RingLinks      卡片模式全图: 领域之间合成的 L 形折线 + 条数
 *   AreaCards      领域卡片 (卡片模式两层; 图模式全图里是透明的, 用来点一团、显示团名) 和知识点标签
 *   StarAreaLines  图模式领域视图: 放大后的树 + 和邻居之间的联系
 *   Dots           知识点的点 (两层之间飞来飞去)
 *   StarAreaNames  图模式领域视图: 每个点的名字、邻居的团名和「其余 N 个」、这一团的团名
 *   OverviewNames  图模式全图: 最重要的几个名字
 *   CardLinks      卡片模式领域视图: 横竖折线
 *   Topic          全图中间的主题
 */

import type { MouseEvent, SVGProps } from "react";
import { type Box, CHIP_H, chipCenter, type Chip, PAD, type Route, ringLink } from "../../utils/concept-map/cards";
import { along, curve, elbow, labelSpots, type Pt, textWidth, drawn, type Graph, type MapSelection, type Dot, type Stars } from "@askfolio/core/concept-map";
import type { Name } from "../../utils/concept-map/names";
import type { StarArea } from "../../utils/concept-map/zoom";
import { areaDot, areaTint, docColor } from "./colors";

/** 各层共用的: 数据、选中状态、点击 (拖动过就不算点) */
export type LayerCtx = {
  graph: Graph;
  area: Map<string, number>;
  selection: MapSelection;
  onSelect: (s: MapSelection) => void;
  onFocus: (area: number | null) => void;
  /** 选中时亮着的知识点 (它自己 + 和它有联系的) */
  lit: Set<string>;
  dimmed: boolean;
  /** 两层之间移动的过渡 (拖动、滚轮时为 0s) */
  move: string;
  /** 包一层点击: 拖动过就不算点, 也不往上传 */
  tap: (fn: () => void) => (e: MouseEvent) => void;
};

const appear = (delay: number) => ({ animationDelay: `${delay}ms` });
const isLinkSelected = (s: MapSelection, i: number) => s?.kind === "link" && s.index === i;
const touches = (s: MapSelection, source: string, target: string) => s?.kind === "concept" && (s.id === source || s.id === target);

/** 一条可以点的联系线: 下面一条宽的透明线方便点, 上面是品牌紫虚线 */
function LinkPath({ d, hit, ...line }: { d: string; hit: number } & SVGProps<SVGPathElement>) {
  return (
    <>
      <path d={d} fill="none" stroke="transparent" strokeWidth={hit} />
      <path d={d} fill="none" className="stroke-brand" {...line} />
    </>
  );
}

function RelationLabel({ at, children }: { at: Pt; children: string }) {
  return (
    <text x={at.x} y={at.y + 4} textAnchor="middle" className="fill-brand text-[11.5px] [paint-order:stroke] stroke-surface stroke-[4px]">
      {children}
    </text>
  );
}

export function StarLines({ ctx, stars, dotAt }: { ctx: LayerCtx; stars: Stars; dotAt: Map<string, Dot> }) {
  const { graph, area, onSelect, tap } = ctx;
  return (
    <g className="animate-tab-in" style={appear(250)}>
      {stars.tree.map(([u, v]) => {
        const a = dotAt.get(u)!;
        const b = dotAt.get(v)!;
        return <line key={`${u}-${v}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="stroke-line" strokeWidth={1.2} />;
      })}
      {graph.relations.map((r, i) => {
        const a = dotAt.get(r.source);
        const b = dotAt.get(r.target);
        if (!a || !b || a.area === b.area || !drawn(r, area)) return null;
        // 弯向中心: 线从团的外侧绕过去
        const { d } = curve(a, { x: ((a.x + b.x) / 2) * 0.75, y: ((a.y + b.y) / 2) * 0.75 }, b);
        return (
          <g key={i} className="cursor-pointer" onClick={tap(() => onSelect({ kind: "link", index: i }))}>
            <LinkPath d={d} hit={12} strokeWidth={1.4} strokeDasharray="4 3" opacity={0.75} />
          </g>
        );
      })}
    </g>
  );
}

export function RingLinks({ ctx, links, boxes }: { ctx: LayerCtx; links: { a: number; b: number; n: number }[]; boxes: Map<number, Box> }) {
  return (
    <g className="animate-tab-in" style={appear(250)}>
      {links.map((l) => {
        const a = boxes.get(l.a);
        const b = boxes.get(l.b);
        if (!a || !b) return null;
        const { pts, label } = ringLink(a, b);
        return (
          <g key={`${l.a}-${l.b}`} className="cursor-pointer" onClick={ctx.tap(() => ctx.onFocus(l.a))}>
            <LinkPath d={elbow(pts, 14)} hit={14} strokeOpacity={0.7} strokeWidth={1.2 + 0.5 * l.n} strokeDasharray="5 4" />
            <circle cx={label.x} cy={label.y} r={10} className="fill-surface stroke-brand" strokeOpacity={0.5} />
            <text x={label.x} y={label.y + 4} textAnchor="middle" className="fill-brand text-[11px]">
              {l.n}
            </text>
          </g>
        );
      })}
    </g>
  );
}

export function AreaCards({
  ctx,
  boxes,
  graphMode,
  focus,
  docsOf,
  areaConcepts,
}: {
  ctx: LayerCtx;
  boxes: Map<number, Box>;
  graphMode: boolean;
  focus: number | null;
  docsOf: (area: number) => number[];
  areaConcepts: (n: number) => string;
}) {
  const { graph, move, tap, onFocus } = ctx;
  return (
    <>
      {[...boxes.values()].map((b) => {
        const shown = b.role !== "hidden";
        const focusCard = b.role === "focus";
        return (
          <g
            key={b.area}
            style={{ transform: `translate(${b.x}px, ${b.y}px)`, transition: `transform ${move}, opacity ${move}`, opacity: shown ? 1 : 0 }}
            pointerEvents={shown ? undefined : "none"}
          >
            <rect
              rx={b.role === "overview" ? 28 : 20}
              fill={areaTint(b.area)}
              // 图模式的全图: 卡片透明 (只用来点: 点一团进入领域视图), 进入时从这一团的范围展开成卡片
              style={{ width: b.w, height: b.h, fillOpacity: b.role === "overview" && graphMode ? 0 : 1, transition: `width ${move}, height ${move}, fill-opacity ${move}` }}
              className={focusCard ? "" : "cursor-pointer"}
              onClick={tap(() => {
                if (!focusCard) onFocus(b.area);
              })}
            />
            {b.role === "overview" && !graphMode ? (
              <RingCardBody key="ov-card" box={b} docs={docsOf(b.area)} count={areaConcepts(graph.communities.find((x) => x.id === b.area)?.size ?? 0)} />
            ) : b.role === "overview" ? (
              <ClusterTitle key="ov-title" box={b} />
            ) : (
              <CardTitle key="card-title" box={b} />
            )}
            {(focusCard || b.role === "neighbor") && <Chips key={`chips-${focus}`} ctx={ctx} box={b} />}
          </g>
        );
      })}
    </>
  );
}

/** 卡片模式的全图: 领域名 + 几个知识点 + 来自哪几份文档 */
function RingCardBody({ box, docs, count }: { box: Box; docs: number[]; count: string }) {
  const below = 28 + box.lines.length * 20;
  return (
    <g className="pointer-events-none animate-tab-in" style={appear(150)}>
      <circle cx={PAD + 2} cy={23} r={5.5} fill={areaDot(box.area)} />
      {box.lines.map((line, i) => (
        <text key={i} x={PAD + 14} y={28 + i * 20} className="fill-ink text-[15px] font-medium">
          {line}
        </text>
      ))}
      <text x={PAD + 14} y={below + 2} className="fill-graphite text-[12px]">
        {count}
      </text>
      {docs.map((d, i) => (
        <rect key={d} x={PAD + 14 + i * 8} y={below + 14} width={5} height={9} rx={1.5} fill={docColor(d)} />
      ))}
    </g>
  );
}

/** 图模式的全图: 团名在这一团的正上方 */
function ClusterTitle({ box }: { box: Box }) {
  const w = textWidth(box.title, 14);
  return (
    <g className="pointer-events-none animate-tab-in" style={appear(200)}>
      <rect x={box.w / 2 - w / 2 - 10} y={6} width={w + 20} height={24} rx={12} className="fill-surface/85" />
      <text x={box.w / 2} y={23} textAnchor="middle" className="fill-ink text-[14px] font-medium">
        {box.title}
      </text>
    </g>
  );
}

/** 卡片模式的领域视图: 卡片左上角的领域名 (中间那张大一点) */
function CardTitle({ box }: { box: Box }) {
  const big = box.role === "focus";
  return (
    <g className="pointer-events-none animate-tab-in" style={appear(150)}>
      <circle cx={PAD + 2} cy={big ? 26 : 23} r={5.5} fill={areaDot(box.area)} />
      {box.lines.map((line, i) => (
        <text key={i} x={PAD + 14} y={(big ? 31 : 28) + i * (big ? 21 : 19)} className="fill-ink font-medium" style={{ fontSize: big ? 16 : 14 }}>
          {line}
        </text>
      ))}
    </g>
  );
}

/** 卡片里的知识点标签: 前面的小色块 = 出现在哪几份文档; 「+N」点了进入那个领域 */
function Chips({ ctx, box }: { ctx: LayerCtx; box: Box }) {
  const { selection, onSelect, onFocus, lit, dimmed, tap } = ctx;
  return (
    <g className="animate-tab-in" style={appear(250)}>
      {box.chips.map((chip: Chip) => {
        const on = lit.has(chip.id);
        const sel = selection?.kind === "concept" && selection.id === chip.id;
        return (
          <g
            key={chip.id}
            className="cursor-pointer"
            opacity={dimmed && !on && !chip.more ? 0.35 : 1}
            onClick={tap(() => (chip.more ? onFocus(box.area) : onSelect(sel ? null : { kind: "concept", id: chip.id })))}
          >
            <rect
              x={chip.x}
              y={chip.y}
              width={chip.w}
              height={CHIP_H}
              rx={CHIP_H / 2}
              className={chip.more ? "fill-surface/60 stroke-transparent" : sel ? "fill-surface stroke-brand" : on ? "fill-surface stroke-brand/40" : "fill-surface stroke-transparent"}
              strokeWidth={sel ? 1.6 : 1.2}
            />
            {chip.docs.map((d, i) => (
              <rect key={d} x={chip.x + 10 + i * 6} y={chip.y + 10} width={5} height={8} rx={1.5} fill={docColor(d)} />
            ))}
            <text x={chip.x + 14 + chip.docs.length * 6} y={chip.y + 18.5} className={chip.more ? "fill-graphite text-[12.5px]" : "fill-ink text-[12.5px]"}>
              {chip.name}
            </text>
          </g>
        );
      })}
    </g>
  );
}

export function StarAreaLines({ ctx, stars, zoom }: { ctx: LayerCtx; stars: Stars; zoom: StarArea }) {
  const { graph, area, selection, onSelect, dimmed, tap } = ctx;
  const place = labelSpots();
  return (
    <g className="animate-tab-in" style={appear(250)}>
      {stars.tree.map(([u, v]) => {
        const a = zoom.pos.get(u),
          b = zoom.pos.get(v);
        if (!a || !b || a.side !== "focus" || b.side !== "focus") return null;
        return <line key={`${u}-${v}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="stroke-line" strokeWidth={1.4} opacity={dimmed ? 0.4 : 1} />;
      })}
      {graph.relations.map((r, i) => {
        if (!drawn(r, area)) return null;
        const a = zoom.pos.get(r.source),
          b = zoom.pos.get(r.target);
        if (!a || !b) return null;
        const sel = isLinkSelected(selection, i);
        const on = sel || touches(selection, r.source, r.target);
        // 微微向上弯一点; 关系名放在靠右 (邻居那头) 的地方, 互相避让
        const { d, at } = curve(a, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 - Math.abs(b.x - a.x) * 0.08 }, b);
        const spot = place([0.6, 0.45, 0.75, 0.35, 0.85].map(at), r.label ? textWidth(r.label, 11.5) + 8 : 0);
        return (
          <g key={`zr-${i}`} className="cursor-pointer" opacity={dimmed && !on ? 0.15 : 1} onClick={tap(() => onSelect(sel ? null : { kind: "link", index: i }))}>
            <LinkPath d={d} hit={14} strokeWidth={on ? 2.2 : 1.6} strokeDasharray="5 4" opacity={on ? 1 : 0.8} />
            {r.label && <RelationLabel at={spot}>{r.label}</RelationLabel>}
          </g>
        );
      })}
    </g>
  );
}

/**
 * 知识点的点. 图模式: 全图在星团里, 进领域视图时这一团放大、邻居里参与联系的点飞到右边那一列, 其余淡出.
 * 卡片模式: 不显示 (全图是卡片; 进出时点飞到卡片里对应的标签上并淡出, 没有标签的飞到卡片中间).
 */
export function Dots({
  ctx,
  stars,
  boxes,
  zoom,
  graphMode,
  overview,
  chipAt,
  crossIds,
  onHover,
}: {
  ctx: LayerCtx;
  stars: Stars;
  boxes: Map<number, Box>;
  zoom: StarArea | null;
  graphMode: boolean;
  overview: boolean;
  chipAt: Map<string, { box: Box; chip: Chip }>;
  /** 有跨领域联系的知识点 (领域视图里带紫色描边) */
  crossIds: Set<string>;
  /** 指针移进 / 移出一个点 (全图里悬停时标出它的名字) */
  onHover: (id: string, inside: boolean) => void;
}) {
  const { selection, onSelect, lit, dimmed, move, tap } = ctx;
  return (
    <>
      {stars.dots.map((d) => {
        const box = boxes.get(d.area);
        const boxCenter = box ? { x: box.x + box.w / 2, y: box.y + box.h / 2 } : d;
        const z = zoom?.pos.get(d.id);
        const visible = graphMode && (overview || !!z);
        const chip = graphMode || overview ? undefined : chipAt.get(d.id);
        const to = z ?? (graphMode ? d : overview ? boxCenter : chip ? chipCenter(chip) : boxCenter);
        const on = lit.has(d.id);
        const sel = selection?.kind === "concept" && selection.id === d.id;
        const linkedOut = z && (z.side === "neighbor" || crossIds.has(d.id));
        return (
          <circle
            key={d.id}
            fill={areaDot(d.area)}
            fillOpacity={d.loose && !z ? 0.55 : d.loose ? 0.6 : 1}
            className={visible ? "cursor-pointer" : ""}
            stroke={sel ? "var(--color-brand)" : linkedOut ? "color-mix(in srgb, var(--color-brand) 70%, transparent)" : "var(--color-surface)"}
            strokeWidth={sel ? 3 : linkedOut ? 2 : d.loose ? 0.5 : 1.5}
            pointerEvents={visible ? undefined : "none"}
            style={{
              r: z ? z.r : d.r,
              transform: `translate(${to.x}px, ${to.y}px)`,
              opacity: !visible ? 0 : zoom && dimmed && !on ? 0.3 : 1,
              transition: `transform ${move}, opacity ${move}, r ${move}`,
            }}
            onPointerEnter={() => onHover(d.id, true)}
            onPointerLeave={() => onHover(d.id, false)}
            onClick={tap(() => onSelect({ kind: "concept", id: d.id }))}
          />
        );
      })}
    </>
  );
}

export function StarAreaNames({
  ctx,
  zoom,
  names,
  focus,
  more,
}: {
  ctx: LayerCtx;
  zoom: StarArea;
  names: (Name & { strong: boolean; loose: boolean })[];
  focus: number | null;
  more: (n: number) => string;
}) {
  const { selection, onSelect, onFocus, lit, dimmed, tap } = ctx;
  const titleW = textWidth(zoom.title, 15);
  return (
    <g className="animate-tab-in" style={appear(300)}>
      {names.map((n) => (
        <text
          key={n.id}
          x={n.x}
          y={n.y}
          textAnchor={n.anchor}
          opacity={dimmed && !lit.has(n.id) ? 0.35 : 1}
          onClick={tap(() => onSelect(selection?.kind === "concept" && selection.id === n.id ? null : { kind: "concept", id: n.id }))}
          className={`cursor-pointer [paint-order:stroke] stroke-surface stroke-[3px] ${n.strong ? "fill-ink text-[13px] font-medium" : n.loose ? "fill-graphite text-[11.5px]" : "fill-ink text-[12.5px]"}`}
        >
          {n.name}
        </text>
      ))}
      {zoom.heads.map((h) => (
        <g key={h.area} className="cursor-pointer" onClick={tap(() => onFocus(h.area))}>
          <rect x={h.x - 12} y={h.y - 4} width={textWidth(h.title, 13) + 24} height={26} rx={13} fill={areaTint(h.area)} />
          <text x={h.x} y={h.y + 13} className="fill-ink text-[13px] font-medium">
            {h.title}
          </text>
          {h.more > 0 && (
            <text x={h.x - 6} y={h.moreY + 4} className="fill-graphite text-[11.5px] hover:fill-brand">
              {more(h.more)}
            </text>
          )}
        </g>
      ))}
      <g className="pointer-events-none">
        <rect x={-titleW / 2 - 14} y={-zoom.R - 48} width={titleW + 28} height={30} rx={15} fill={areaTint(focus ?? 0)} />
        <text y={-zoom.R - 28} textAnchor="middle" className="fill-ink text-[15px] font-medium">
          {zoom.title}
        </text>
      </g>
    </g>
  );
}

export function OverviewNames({ names }: { names: (Name & { hover: boolean })[] }) {
  return (
    <g className="pointer-events-none animate-tab-in" style={appear(300)}>
      {names.map((n) => (
        <text
          key={n.id}
          x={n.x}
          y={n.y}
          textAnchor={n.anchor}
          className={n.hover ? "fill-ink text-[12.5px] font-medium [paint-order:stroke] stroke-surface stroke-[4px]" : "fill-graphite text-[11.5px] [paint-order:stroke] stroke-surface stroke-[3px]"}
        >
          {n.name}
        </text>
      ))}
    </g>
  );
}

export function CardLinks({ ctx, routes }: { ctx: LayerCtx; routes: Map<number, Route> }) {
  const { graph, selection, onSelect, dimmed, tap } = ctx;
  // 关系名先放在中间那段竖线的中点, 和已经放好的关系名重叠就沿着线往两头挪
  const place = labelSpots();
  return (
    <g className="animate-tab-in" style={appear(300)}>
      {graph.relations.map((r, i) => {
        const route = routes.get(i);
        if (!route) return null;
        const { pts, lane } = route;
        const sel = isLinkSelected(selection, i);
        const on = sel || touches(selection, r.source, r.target);
        const spot = place(
          [0.5, 0.25, 0.75, 0, 1].map((t) => along(lane, t)).concat([0.3, 0.7].map((t) => along(pts, t))),
          r.label ? textWidth(r.label, 11.5) + 8 : 0,
        );
        const [a, b] = [pts[0], pts[pts.length - 1]];
        return (
          <g key={`r-${i}`} className="cursor-pointer" opacity={dimmed && !on ? 0.15 : 1} onClick={tap(() => onSelect(sel ? null : { kind: "link", index: i }))}>
            <LinkPath d={elbow(pts)} hit={14} strokeWidth={on ? 2.2 : 1.6} strokeDasharray="5 4" opacity={on ? 1 : 0.75} />
            <circle cx={a.x} cy={a.y} r={3} className="fill-brand" />
            <circle cx={b.x} cy={b.y} r={3} className="fill-brand" />
            {r.label && <RelationLabel at={spot}>{r.label}</RelationLabel>}
          </g>
        );
      })}
    </g>
  );
}

export function Topic({ topic }: { topic: string }) {
  return (
    <g className="pointer-events-none animate-tab-in" style={appear(250)}>
      <text y={6} textAnchor="middle" className="fill-ink text-[16px] font-medium [paint-order:stroke] stroke-surface stroke-[5px]">
        {topic}
      </text>
    </g>
  );
}
