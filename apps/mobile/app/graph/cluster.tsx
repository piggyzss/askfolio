/**
 * 知识点图谱 · 一团的联系图 (手机端; 作者选的「A 的全屏地图 + B 看联系的方式」). 从全屏地图点团名 / 点一个点进来.
 *   上面   这一团的放射树放大, 每个点标名字;  中间  关系名一条带子;  下面  有联系的别的领域的知识点
 *   怎么排在 features/graph/cluster-layout.ts (纯函数, 有测试), 这里只画, 再叠上能点的透明按钮
 *   点关系名 → 从底部升起这条联系的出处 (features/graph/link-sheet.tsx, 和领域页同一个抽屉)
 *   点下面的知识点 → 进那个领域的联系图
 * 参数: kb, area = 领域 id, title = 知识库名, concept = 从哪个点进来的 (圈出来, 它的线加粗).
 */

import { linksOfArea, starLayout } from "@askfolio/core/concept-map";
import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, useWindowDimensions, View } from "react-native";
import Svg, { Circle, G, Line, Path, Rect, Text as SvgText } from "react-native-svg";
import { AREA_PX, CHIP_PX, clusterLayout, LABEL_PX, NAME_PX } from "@/features/graph/cluster-layout";
import { LinkSheet } from "@/features/graph/link-sheet";
import { areaColor } from "@/features/graph/parts";
import { reloadGraph, useGraph } from "@/features/graph/store";
import { useT } from "@/i18n";
import { COLUMN_MAX, font, space, ui } from "@/theme";
import { tint } from "@/ui/blocks";
import { LoadState } from "@/ui/load-state";
import { RoundButton } from "@/ui/round-button";
import { Screen } from "@/ui/screen";
import { T } from "@/ui/text";

const CANVAS = { w: 700, h: 1150 }; // 和全屏地图同一份排版

export default function GraphCluster() {
  const t = useT();
  const { kb, area: areaParam, title, concept: from } = useLocalSearchParams<{ kb: string; area: string; title?: string; concept?: string }>();
  const id = Number(areaParam);
  const { graph, error } = useGraph(kb, { refresh: false });
  const { width } = useWindowDimensions();
  const W = Math.min(width, COLUMN_MAX) - space[5] * 2;
  const stars = useMemo(() => (graph ? starLayout(graph, CANVAS) : null), [graph]);
  const layout = useMemo(() => (graph && stars ? clusterLayout(graph, stars, id, W, space[2]) : null), [graph, stars, id, W]);
  const [open, setOpen] = useState<number | null>(null);

  const area = graph?.communities.find((c) => c.id === id);
  if (!graph || !stars || !layout || !area) {
    return (
      <Screen>
        <RoundButton icon="chevron-left" label={t.ui.back} />
        {!graph && <LoadState failed={error} onRetry={() => void reloadGraph(kb)} />}
      </Screen>
    );
  }
  const links = linksOfArea(graph, id);
  const { pos, names } = layout;
  const strong = (k: number) => !!from && layout.links.some((l) => l.k === k && l.me === from);
  const openArea = (a: number, concept: string) => router.push({ pathname: "/graph/cluster", params: { kb, area: String(a), title: title ?? "", concept } });

  return (
    <Screen>
      <RoundButton icon="chevron-left" label={t.ui.back} />
      <T variant="eyebrow" style={{ marginTop: space[5], textTransform: "none" }}>{t.mobile.graph.areaEyebrow(area.size)}</T>
      <T variant="display" style={{ marginTop: space[2] }}>{area.title}</T>
      <T variant="small" style={{ marginTop: space[1] }}>{links.length ? t.mobile.graph.clusterHint : t.mobile.graph.noLinks}</T>

      <View style={{ marginTop: space[4] }}>
        <Svg width={W} height={layout.height}>
          {stars.tree.map(([u, w]) => {
            const a = pos.get(u),
              b = pos.get(w);
            if (!a || !b) return null;
            return <Line key={`${u}-${w}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={ui.line} strokeWidth={1.3} />;
          })}
          {/* 线: 树上的点 → 关系名 (带子里自己那一行) → 下面的知识点 */}
          {layout.links.map((l) => (
            <G key={l.k}>
              <Path d={l.path} fill="none" stroke={ui.brand} strokeWidth={strong(l.k) ? 2.2 : 1.4} strokeDasharray="4 3" strokeOpacity={strong(l.k) || !from ? 0.85 : 0.4} />
              {l.label ? (
                <>
                  <Rect x={l.lx - l.lw / 2} y={l.ly - 10} width={l.lw} height={20} rx={10} fill={ui.paper} stroke={ui.brand} strokeOpacity={0.35} />
                  <SvgText x={l.lx} y={l.ly + 4} fontSize={LABEL_PX} fontFamily={font.regular} textAnchor="middle" fill={ui.brand}>
                    {l.label}
                  </SvgText>
                </>
              ) : null}
            </G>
          ))}
          {[...pos].map(([cid, p]) => {
            const sel = cid === from;
            return <Circle key={cid} cx={p.x} cy={p.y} r={p.r} fill={ui.art[areaColor(id)]} opacity={p.loose ? 0.6 : 1} stroke={sel ? ui.brand : ui.paper} strokeWidth={sel ? 3 : 1} />;
          })}
          {names.map((n) => (
            <SvgText key={n.id} x={n.x} y={n.y} fontSize={NAME_PX} fontFamily={font.regular} textAnchor={n.anchor} fill={n.id === from ? ui.brand : ui.ink}>
              {n.label}
            </SvgText>
          ))}
          {/* 下面: 别的领域的知识点 (点了进那个领域) */}
          {layout.links.map((l) => (
            <G key={`cell-${l.k}`}>
              <Rect x={l.x - l.chipW / 2} y={l.y - 16} width={l.chipW} height={26} rx={13} fill={tint(areaColor(l.otherArea), 0.6)} />
              <SvgText x={l.x} y={l.y + 1} fontSize={CHIP_PX} fontFamily={font.regular} textAnchor="middle" fill={ui.ink}>
                {l.chip}
              </SvgText>
              <SvgText x={l.x} y={l.y + 26} fontSize={AREA_PX} fontFamily={font.regular} textAnchor="middle" fill={ui.graphite}>
                {l.areaName}
              </SvgText>
            </G>
          ))}
        </Svg>
        {/* 能点的地方 (透明按钮叠在图上; SVG 元素的点击在网页预览里不认, 手指按的范围也小): 关系名 → 出处; 下面的知识点 → 那个领域 */}
        {layout.links.map((l) => (
          <View key={`hit-${l.k}`} pointerEvents="box-none" style={{ position: "absolute", left: 0, top: 0 }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={l.label || (graph.concepts.find((c) => c.id === l.other)?.name ?? "")}
              onPress={() => setOpen(l.k)}
              style={{ position: "absolute", left: l.lx - l.lw / 2 - 4, top: l.ly - 14, width: l.lw + 8, height: 28 }}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={graph.concepts.find((c) => c.id === l.other)?.name ?? ""}
              onPress={() => openArea(l.otherArea, l.other)}
              style={{ position: "absolute", left: l.x - l.cellW / 2, top: l.y - 20, width: l.cellW, height: 52 }}
            />
          </View>
        ))}
      </View>

      <LinkSheet graph={graph} link={open === null ? null : (links[open]?.r ?? null)} mine={id} position={{ index: open ?? 0, total: links.length }} onClose={() => setOpen(null)} />
    </Screen>
  );
}
