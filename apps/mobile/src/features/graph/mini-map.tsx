/**
 * 全图页上面那张小星团 (只看不点, 点下面的领域方块进去): 和网页图模式的全图是同一套排版
 * (@askfolio/core/concept-map 的 starLayout), 按网页画布的大小排好再整体缩进手机的宽度.
 * 每团一个领域: 团里是放射树 (淡灰细线), 团名在团上面; 领域之间有联系的画一条紫色虚线.
 */

import type { KnowledgeGraph } from "@askfolio/core/api";
import { areaOf, curve, drawn, starLayout } from "@askfolio/core/concept-map";
import { useMemo } from "react";
import Svg, { Circle, Line, Path, Text as SvgText } from "react-native-svg";
import { font as FONT, ui } from "@/theme";
import { areaColor } from "./parts";

/** 按网页的画布大小排 (团之间的距离、团的大小都按这个算好), 再缩进手机宽度 */
const CANVAS = { w: 1100, h: 760 };
const TITLE_PX = 10; // 团名在手机上的字号 (缩放前要放大)

export function MiniMap({ graph, width }: { graph: KnowledgeGraph; width: number }) {
  const stars = useMemo(() => starLayout(graph, CANVAS), [graph]);
  const area = useMemo(() => areaOf(graph), [graph]);
  const dotAt = new Map(stars.dots.map((d) => [d.id, d]));
  const rects = [...stars.clusters.values()];
  if (!rects.length) return null;
  const x0 = Math.min(...rects.map((r) => r.x)),
    x1 = Math.max(...rects.map((r) => r.x + r.w));
  const y0 = Math.min(...rects.map((r) => r.y)),
    y1 = Math.max(...rects.map((r) => r.y + r.h));
  const scale = width / (x1 - x0);
  const height = (y1 - y0) * scale;
  const fontPx = TITLE_PX / scale;
  const title = (id: number) => {
    const t = graph.communities.find((c) => c.id === id)?.title ?? "";
    return t.length > 9 ? `${t.slice(0, 8)}…` : t;
  };
  return (
    <Svg width={width} height={height} viewBox={`${x0} ${y0} ${x1 - x0} ${y1 - y0}`}>
      {stars.tree.map(([u, v]) => {
        const a = dotAt.get(u)!,
          b = dotAt.get(v)!;
        return <Line key={`${u}-${v}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={ui.line} strokeWidth={1 / scale} />;
      })}
      {graph.relations.map((r, i) => {
        const a = dotAt.get(r.source),
          b = dotAt.get(r.target);
        if (!a || !b || !drawn(r, area)) return null;
        // 和网页一样弯向中心, 从团的外侧绕过去
        const { d } = curve(a, { x: ((a.x + b.x) / 2) * 0.75, y: ((a.y + b.y) / 2) * 0.75 }, b);
        return <Path key={i} d={d} fill="none" stroke={ui.brand} strokeOpacity={0.6} strokeWidth={1 / scale} strokeDasharray={`${3 / scale} ${3 / scale}`} />;
      })}
      {stars.dots.map((d) => (
        <Circle key={d.id} cx={d.x} cy={d.y} r={d.r * 1.5} fill={ui.art[areaColor(d.area)]} opacity={d.loose ? 0.55 : 1} />
      ))}
      {[...stars.clusters].map(([id, c]) => (
        <SvgText key={id} x={c.x + c.w / 2} y={c.y + 26} fontSize={fontPx} fontFamily={FONT.regular} textAnchor="middle" fill={ui.ink}>
          {title(id)}
        </SvgText>
      ))}
    </Svg>
  );
}
