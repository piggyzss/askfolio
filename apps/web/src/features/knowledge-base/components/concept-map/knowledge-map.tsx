"use client";

/**
 * 知识点图谱第二版的画布: 以知识库为单位的知识架构 (设计见 docs/ideas/rag/concept-map-v2.md, 2026-11-26 和作者一起定的).
 * 要解决的: 读了几篇其实有关联的文档, 脑子里串不起来 —— 这张图把零散的知识点拼成一张完整的地图,
 * 并告诉你每条联系是怎么来的、出处在哪.
 *
 * 两层, 每层都一屏放得下, 不靠缩放看细节 (之前一张大图靠缩放: 放大才看得清知识点, 放大后联系的另一头又要拖很远才找得到).
 * 两种视图 (右上角切换), 两层用同一种:
 *
 *              全图 (这个知识库分几块、哪几块连着)        领域视图 (这一块有什么、和别的块具体怎么连)
 *   图模式     星团: 一团一个领域, 团里是放射树          这一团放大、每个点标名字, 有联系的邻居排在右边一列
 *   卡片模式   领域卡片围一圈, 之间的线标联系条数        这个领域的全部知识点标签, 有联系的邻居卡片排在旁边, 横竖折线
 *
 * 点一团 / 一张卡片进入领域视图, 左上角「← 全图」或 Esc 返回. 进出时点和卡片平滑移动 (CSS transition), 让人知道自己从哪进来;
 * 缩放和拖动还在, 只是辅助. 线只画跨领域、有原文出处的联系 (后端逐字核对过); 点知识点 / 联系 → 说明卡 (map-details.tsx).
 *
 * 排版全在 utils/concept-map/ (纯函数, 有测试); 这里管状态 (镜头、悬停、拖动)、事件, 各层怎么画在 map-layers.tsx.
 * 坐标只在浏览器里算 (要知道容器多大).
 */

import { type MouseEvent, useEffect, useMemo, useRef, useState } from "react";
import { IconButton } from "@/components/ui/icon-button";
import { ChevronLeftIcon, FitIcon, MinusIcon, PlusIcon } from "@/components/ui/icons";
import { Segmented } from "@/components/ui/segmented";
import { fitView, K_MAX, K_MIN } from "../../utils/concept-map/camera";
import { cardAreaView, cardLinkRoutes, cardRing, chipIndex, clusterBoxes, docsOf } from "../../utils/concept-map/cards";
import { areaLinks, areaOf, drawn, type Graph, type MapMode, type MapSelection, starLayout, type View, zoomAround } from "@askfolio/core/concept-map";
import { areaViewNames, overviewNames } from "../../utils/concept-map/names";
import { starAreaView } from "../../utils/concept-map/zoom";
import { docColor } from "./colors";
import { AreaCards, CardLinks, Dots, type LayerCtx, OverviewNames, RingLinks, StarAreaLines, StarAreaNames, StarLines, Topic } from "./map-layers";

/** 说明卡占的宽度 (它浮在画布右侧时, 图避开这一块) */
export const PANEL_W = 336;

const MOVE = "450ms cubic-bezier(0.22, 1, 0.36, 1)";

type Labels = {
  areaConcepts: (n: number) => string;
  view: string;
  viewGraph: string;
  viewCards: string;
  docs: string;
  back: string;
  more: (n: number) => string;
  zoomIn: string;
  zoomOut: string;
  fit: string;
};

export function KnowledgeMap({
  graph,
  selection,
  onSelect,
  focus,
  onFocus,
  mode,
  onMode,
  reserve = 0,
  labels,
}: {
  graph: Graph;
  selection: MapSelection;
  onSelect: (s: MapSelection) => void;
  /** 领域视图: 哪个领域在中间; null = 全图 */
  focus: number | null;
  onFocus: (area: number | null) => void;
  mode: MapMode;
  onMode: (mode: MapMode) => void;
  /** 右侧被说明卡盖住的宽度 (px): 图放在剩下的地方 */
  reserve?: number;
  labels: Labels;
}) {
  const docIndex = useMemo(() => new Map(graph.documents.map((d, i) => [d.id, i])), [graph.documents]);
  const area = useMemo(() => areaOf(graph), [graph]);
  const graphMode = mode === "graph";
  const overview = focus === null;

  const wrapRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const availW = Math.max(320, size.w - reserve);
  // 只在宽高真的变了时重新排 (ResizeObserver 可能报一样的大小)
  const canvas = useMemo(() => ({ w: size.w, h: size.h }), [size.w, size.h]);

  // ---- 排版. 星团只按整个画布的大小算一次 (进出领域视图时不变): 回到全图时点飞回原来的位置
  const stars = useMemo(() => (canvas.w ? starLayout(graph, canvas) : null), [graph, canvas]);
  const boxes = useMemo(() => {
    if (!stars) return null;
    const ov = graphMode ? clusterBoxes(graph, stars.clusters) : cardRing(graph, canvas, stars.clusters);
    return cardAreaView(graph, docIndex, focus, { w: availW, h: canvas.h }, ov);
  }, [stars, graphMode, graph, canvas, docIndex, focus, availW]);
  // 图模式的领域视图 (按整个画布排, 不管说明卡)
  const zoom = useMemo(() => (graphMode && focus !== null && stars ? starAreaView(graph, stars.dots, focus, canvas) : null), [graphMode, focus, stars, graph, canvas]);
  const chipAt = useMemo(() => chipIndex(boxes ?? new Map()), [boxes]);
  const routes = useMemo(() => (boxes ? cardLinkRoutes(graph, boxes, focus) : new Map()), [graph, boxes, focus]);
  const ringLinks = useMemo(() => areaLinks(graph), [graph]);
  const crossIds = useMemo(() => new Set(graph.relations.filter((r) => drawn(r, area)).flatMap((r) => [r.source, r.target])), [graph.relations, area]);
  const [hover, setHover] = useState<string | null>(null);
  const dotAt = useMemo(() => new Map((stars?.dots ?? []).map((d) => [d.id, d])), [stars]);
  const names = useMemo(() => (stars ? overviewNames(graph, stars, hover) : []), [graph, stars, hover]);
  const zoomNames = useMemo(() => (zoom && stars ? areaViewNames(graph, zoom, stars) : []), [graph, zoom, stars]);

  // 选中的东西不在当前这一层能看到的地方 → 换到它所在的领域 (联系: 换到起点的领域, 终点就是邻居)
  useEffect(() => {
    if (!boxes || !selection) return;
    const visible = (id: string) => (zoom ? zoom.pos.has(id) : !graphMode && chipAt.has(id));
    const ends = selection.kind === "concept" ? [selection.id] : [graph.relations[selection.index]?.source, graph.relations[selection.index]?.target];
    if (ends.some((id) => id === undefined) || ends.every((id) => visible(id!))) return;
    const a = area.get(ends[0]!);
    if (a !== undefined && a >= 0) onFocus(a);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selection, boxes, zoom]);

  // Esc: 先取消选中, 再回到全图 (文档抽屉开着时它自己处理 Esc)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || document.querySelector("dialog[open]")) return;
      if (selection) onSelect(null);
      else if (focus !== null) onFocus(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selection, focus, onSelect, onFocus]);

  // 选中时: 哪些知识点亮着 (它自己 + 和它有联系的, 包括同一张卡片里的)
  const lit = useMemo(() => {
    const s = new Set<string>();
    if (selection?.kind === "concept") {
      s.add(selection.id);
      for (const r of graph.relations) if (r.kind && (r.source === selection.id || r.target === selection.id)) s.add(r.source).add(r.target);
    } else if (selection?.kind === "link") {
      const r = graph.relations[selection.index];
      if (r) s.add(r.source).add(r.target);
    }
    return s;
  }, [selection, graph.relations]);

  // ---- 镜头. 换层 / 容器变了 → 自动放进可用区域; 换层时卡片和镜头一起平滑移动, 拖动、滚轮时不要过渡 (会拖泥带水)
  const [view, setView] = useState<View>({ k: 1, x: 0, y: 0 });
  const fit = useMemo(() => {
    if (!boxes) return { k: 1, x: 0, y: 0 };
    const shown = zoom ? [zoom.bbox] : [...boxes.values()].filter((b) => b.role !== "hidden");
    return fitView(shown, canvas, availW, !!zoom);
  }, [boxes, zoom, availW, canvas]);
  const [animating, setAnimating] = useState(true);
  useEffect(() => {
    setAnimating(true);
    setView(fit);
  }, [fit]);
  const zoomBy = (f: number, cx = availW / 2, cy = size.h / 2) => setView((v) => zoomAround(v, f, cx, cy, K_MIN, K_MAX));
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      setAnimating(false);
      const rect = el.getBoundingClientRect();
      const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      zoomBy(Math.exp(-dy * (e.ctrlKey ? 0.01 : 0.002)), e.clientX - rect.left, e.clientY - rect.top);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  });

  // ---- 拖动. 拖过了就不算点击 (moved)
  const drag = useRef<{ x: number; y: number; vx: number; vy: number; moved: boolean } | null>(null);
  const moved = useRef(false);
  const ctx: LayerCtx = {
    graph,
    area,
    selection,
    onSelect,
    onFocus,
    lit,
    dimmed: selection !== null,
    move: animating ? MOVE : "0s",
    tap: (fn) => (e: MouseEvent) => {
      e.stopPropagation();
      if (!moved.current) fn();
    },
  };

  return (
    <div ref={wrapRef} className="absolute inset-0 touch-none select-none overflow-hidden">
      <svg
        width={size.w}
        height={size.h}
        className="block"
        role="img"
        aria-label={graph.topic ?? "knowledge map"}
        onPointerDown={(e) => {
          drag.current = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y, moved: false };
          moved.current = false;
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          // 真的拖起来了才捕获指针 (一按下就捕获的话, 浏览器会把 click 交给整个画布, 卡片和标签收不到)
          if (!d.moved && Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y) > 4) {
            d.moved = moved.current = true;
            setAnimating(false);
            (e.currentTarget as Element).setPointerCapture(e.pointerId);
          }
          if (d.moved) setView((v) => ({ ...v, x: d.vx + e.clientX - d.x, y: d.vy + e.clientY - d.y }));
        }}
        onPointerUp={(e) => {
          const d = drag.current;
          drag.current = null;
          // 点空白处: 取消选中
          if (d && !d.moved && (e.target as Element).getAttribute("data-bg") !== null && selection) onSelect(null);
        }}
      >
        <rect data-bg="" width={size.w} height={size.h} fill="transparent" />
        {boxes && (
          <g style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})`, transition: `transform ${ctx.move}` }}>
            {overview && graphMode && stars && <StarLines key="ov-lines" ctx={ctx} stars={stars} dotAt={dotAt} />}
            {overview && !graphMode && <RingLinks key="ov-cards-lines" ctx={ctx} links={ringLinks} boxes={boxes} />}
            {(overview || !graphMode) && (
              <AreaCards ctx={ctx} boxes={boxes} graphMode={graphMode} focus={focus} docsOf={(a) => docsOf(graph, docIndex, a)} areaConcepts={labels.areaConcepts} />
            )}
            {zoom && stars && <StarAreaLines key={`zoom-lines-${focus}`} ctx={ctx} stars={stars} zoom={zoom} />}
            {stars && (
              <Dots
                ctx={ctx}
                stars={stars}
                boxes={boxes}
                zoom={zoom}
                graphMode={graphMode}
                overview={overview}
                chipAt={chipAt}
                crossIds={crossIds}
                onHover={(id, inside) => setHover((h) => (inside ? id : h === id ? null : h))}
              />
            )}
            {zoom && <StarAreaNames key={`zoom-names-${focus}`} ctx={ctx} zoom={zoom} names={zoomNames} focus={focus} more={labels.more} />}
            {overview && graphMode && <OverviewNames key="ov-names" names={names} />}
            {!overview && !graphMode && <CardLinks key={`links-${focus}`} ctx={ctx} routes={routes} />}
            {overview && <Topic key="topic" topic={graph.topic ?? ""} />}
          </g>
        )}
      </svg>

      {/* 左上: 领域视图的「← 全图」(用法提示在画布外面, concept-map.tsx 的 MapView). 右上: 图 / 卡片. 左下: 文档图例. 右下: 缩放 */}
      {!overview && (
        <button
          type="button"
          onClick={() => onFocus(null)}
          className="absolute top-4 left-4 flex items-center gap-1 rounded-full bg-surface/90 px-3 py-1.5 text-sm text-ink shadow-sm backdrop-blur transition hover:text-brand"
        >
          <ChevronLeftIcon />
          {labels.back}
        </button>
      )}
      <div className="absolute top-4 transition-[right] duration-300" style={{ right: 16 + reserve }}>
        <Segmented
          label={labels.view}
          size="xs"
          value={mode}
          onChange={onMode}
          options={[
            { value: "graph", label: labels.viewGraph },
            { value: "cards", label: labels.viewCards },
          ]}
        />
      </div>
      <div className="absolute bottom-4 left-4 max-w-[calc(100%-10rem)] rounded-xl bg-surface/90 px-3 py-2 text-xs backdrop-blur">
        <p className="text-graphite">{labels.docs}</p>
        <ul className="mt-1 space-y-0.5">
          {graph.documents.map((d, i) => (
            <li key={d.id} className="flex items-center gap-1.5 text-ink">
              <span className="h-2.5 w-1.5 shrink-0 rounded-sm" style={{ background: docColor(i) }} />
              <span className="truncate">{d.name}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="absolute bottom-4 flex flex-col gap-1 rounded-xl bg-surface/90 p-1 backdrop-blur" style={{ right: 16 + reserve }}>
        {(
          [
            [labels.zoomIn, <PlusIcon key="in" />, () => zoomBy(1.4)],
            [labels.zoomOut, <MinusIcon key="out" />, () => zoomBy(1 / 1.4)],
            [labels.fit, <FitIcon key="fit" />, () => setView(fit)],
          ] as const
        ).map(([label, icon, act]) => (
          <IconButton
            key={label}
            label={label}
            tip={false}
            size="sm"
            onClick={() => {
              setAnimating(true);
              act();
            }}
          >
            {icon}
          </IconButton>
        ))}
      </div>
    </div>
  );
}
