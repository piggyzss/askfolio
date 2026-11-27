/**
 * 知识点图谱 · 全屏地图 (手机端; 作者在三套稿子里选的 A, 联系的看法用 B: 见 docs/ideas/learn/mobile-more-ways.md).
 * 从全图页的小星团 (或「放大看」) 进来, 从底部升起盖满全屏.
 *   双指缩放、单指拖动 (React Native 自带的 PanResponder, 不用另装手势库: Expo Go 和现有的开发包都能用)
 *   越放大写得越细: 缩小时只标领域名; 放大到点能看清时, 屏幕里的每个点都标名字 (互不重叠, 放不下的不标)
 *   点团名: 进这一团的「联系图」(graph/cluster.tsx): 这一团放大在上, 有联系的领域排在下面, 点线看出处
 *   右下角 + / − / 全图 (模拟器和网页预览里不好双指)
 * 排版和网页图模式的全图同一套 (@askfolio/core/concept-map 的 starLayout), 按竖着的画布排, 竖屏放得满一点.
 * 拖动、缩放的过程中只动整张图, 松手后才按新的倍数重新排名字: features/graph/use-pan-zoom.ts (换算和为什么不闪跳见 pan-zoom.ts).
 * 每个镜头下画什么、画在哪 (适配屏幕、团名、名字) 在 features/graph/map-layout.ts (纯函数, 有测试), 这里只画.
 * 参数: kb = 知识库 id, title = 知识库名.
 */

import { areaOf, curve, drawn, starLayout, type View } from "@askfolio/core/concept-map";
import { Feather } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { Animated, Pressable, useWindowDimensions, View as RNView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, G, Line, Path, Rect, Text as SvgText } from "react-native-svg";
import { AREA_PX, dotRadius, fitMap, mapNames, mapPills, NAME_PX, PILL_H } from "@/features/graph/map-layout";
import { areaColor } from "@/features/graph/parts";
import { reloadGraph, useGraph } from "@/features/graph/store";
import { usePanZoom } from "@/features/graph/use-pan-zoom";
import { useT } from "@/i18n";
import { font, iconSize, pressedOpacity, radius, shadow, space, typo, ui } from "@/theme";
import { tint } from "@/ui/blocks";
import { LoadState } from "@/ui/load-state";
import { RoundButton } from "@/ui/round-button";
import { T } from "@/ui/text";

/** 按竖着的画布排 (团沿竖的椭圆排一圈) */
const CANVAS = { w: 700, h: 1150 };
const K_MIN = 0.25;
const K_MAX = 3;

export default function GraphMap() {
  const t = useT();
  const { kb, title } = useLocalSearchParams<{ kb: string; title?: string }>();
  const { graph, error } = useGraph(kb, { refresh: false });
  const insets = useSafeAreaInsets();
  const { width: W, height: H } = useWindowDimensions();
  const stars = useMemo(() => (graph ? starLayout(graph, CANVAS) : null), [graph]);

  // 全图放进屏幕 (上面让出标题栏, 下面让出按钮)
  const top = insets.top + 64;
  const bottom = insets.bottom + 24;
  const fit = useMemo(() => (stars ? fitMap(stars, { x: 12, y: top, w: W - 24, h: H - top - bottom }) : { k: 1, x: 0, y: 0 }), [stars, W, H, top, bottom]);
  const [view, setView] = useState<View | null>(null);
  const v = view ?? fit;
  const pz = usePanZoom({ view: v, center: { x: W / 2, y: H / 2 }, kMin: K_MIN, kMax: K_MAX, onCommit: setView });

  // 这个镜头下的团名和名字: 只在镜头变了 (松手、按按钮) 时重新排, 拖动过程中不算
  const pills = useMemo(() => (graph && stars ? mapPills(graph, stars, v) : []), [graph, stars, v]);
  const names = useMemo(() => (graph && stars ? mapNames(graph, stars, v, { w: W, h: H }, pills) : []), [graph, stars, v, W, H, pills]);

  if (!graph || !stars) {
    return (
      <RNView style={{ flex: 1, backgroundColor: ui.paper, paddingTop: insets.top + space[3], paddingHorizontal: space[5] }}>
        <RoundButton icon="x" label={t.ui.close} />
        <LoadState failed={error} onRetry={() => void reloadGraph(kb)} />
      </RNView>
    );
  }

  const area = areaOf(graph);
  const P = (p: { x: number; y: number }) => ({ x: p.x * v.k + v.x, y: p.y * v.k + v.y });
  const dotAt = new Map(stars.dots.map((d) => [d.id, d]));
  const openCluster = (a: number) => router.push({ pathname: "/graph/cluster", params: { kb, area: String(a), title: title ?? "" } });

  return (
    <RNView style={{ flex: 1, backgroundColor: ui.paper }} {...pz.panHandlers}>
      <Animated.View style={pz.style}>
        <Svg width={W} height={H}>
          {stars.tree.map(([u, w]) => {
            const a = P(dotAt.get(u)!),
              b = P(dotAt.get(w)!);
            return <Line key={`${u}-${w}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={ui.line} strokeWidth={Math.max(0.8, Math.min(1.6, v.k))} />;
          })}
          {graph.relations.map((r, i) => {
            const a = dotAt.get(r.source),
              b = dotAt.get(r.target);
            if (!a || !b || !drawn(r, area)) return null;
            const { d } = curve(P(a), P({ x: ((a.x + b.x) / 2) * 0.75, y: ((a.y + b.y) / 2) * 0.75 }), P(b));
            return <Path key={i} d={d} fill="none" stroke={ui.brand} strokeOpacity={0.7} strokeWidth={1.3} strokeDasharray="4 3" />;
          })}
          {stars.dots.map((d) => {
            const p = P(d);
            return (
              <Circle
                key={d.id}
                cx={p.x}
                cy={p.y}
                r={dotRadius(d.r, v.k)}
                fill={ui.art[areaColor(d.area)]}
                opacity={d.loose ? 0.6 : 1}
                stroke={ui.paper}
                strokeWidth={1}
              />
            );
          })}
          {names.map((n) => (
            <SvgText key={n.id} x={n.x} y={n.y} fontSize={NAME_PX} fontFamily={font.regular} textAnchor={n.anchor} fill={n.loose ? ui.graphite : ui.ink}>
              {n.label}
            </SvgText>
          ))}
          {pills.map((p) => (
            <G key={p.id}>
              <Rect x={p.x} y={p.y} width={p.w} height={PILL_H} rx={PILL_H / 2} fill={tint(areaColor(p.id), 0.6)} />
              <SvgText x={p.x + p.w / 2} y={p.y + 17} fontSize={AREA_PX} fontFamily={font.medium} textAnchor="middle" fill={ui.ink}>
                {p.label}
              </SvgText>
            </G>
          ))}
        </Svg>
        {/* 团名能点: 透明的按钮叠在团名上 (SVG 元素的点击在网页预览里不认, 手指按的范围也小) */}
        {pills.map((p) => (
          <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={p.label} onPress={() => openCluster(p.id)} style={{ position: "absolute", left: p.x - 6, top: p.y - 8, width: p.w + 12, height: 42 }} />
        ))}
      </Animated.View>

      {/* 顶栏: 关闭 + 标题 + 一句用法 */}
      <RNView pointerEvents="box-none" style={{ position: "absolute", top: insets.top + space[3], left: space[4], right: space[4], flexDirection: "row", alignItems: "center", gap: space[3] }}>
        <RoundButton icon="x" label={t.ui.close} />
        <RNView style={{ flex: 1, backgroundColor: ui.paper, borderRadius: radius.md, paddingHorizontal: space[2], paddingVertical: space[1] }}>
          <T variant="heading" numberOfLines={1} style={{ ...typo[15] }}>{graph.topic ?? t.kb.graph.title}</T>
          <T variant="small" numberOfLines={1} style={{ ...typo[12] }}>{t.mobile.graph.mapHint}</T>
        </RNView>
      </RNView>
      {/* 右下角: 放大 / 缩小 / 全图 */}
      <RNView style={{ position: "absolute", right: space[4], bottom: insets.bottom + space[4], gap: space[2] }}>
        {(
          [
            ["plus", t.kb.graph.zoomIn, () => pz.zoomBy(1.5)],
            ["minus", t.kb.graph.zoomOut, () => pz.zoomBy(1 / 1.5)],
            ["maximize", t.kb.graph.fit, () => setView(null)],
          ] as const
        ).map(([icon, label, act]) => (
          <Pressable
            key={icon}
            accessibilityRole="button"
            accessibilityLabel={label}
            onPress={act}
            style={({ pressed }) => ({ width: 40, height: 40, borderRadius: radius.pill, backgroundColor: ui.card, boxShadow: shadow.hairline, alignItems: "center", justifyContent: "center", opacity: pressed ? pressedOpacity : 1 })}
          >
            <Feather name={icon} size={iconSize[16]} color={ui.ink} />
          </Pressable>
        ))}
      </RNView>
    </RNView>
  );
}
