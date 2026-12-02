/**
 * 知识点图谱 · 全图 (手机端; 网页是 /kb/{id}/graph). 从「更多练法」进来. 设计见 docs/ideas/learn/mobile-more-ways.md
 * (作者在三套稿子里定的合并稿: 上面 B 的星团, 不要淡紫底; 其余照 A).
 *   头部      返回 + 「知识库 · 几份文档」+ 标题
 *   星团      白卡: 主题 + Folio, 下面一张小星团 (和网页图模式的全图同一套排版); 点它或「放大看」进全屏地图 (graph/map.tsx)
 *   领域方块  两列粉彩方块: 领域名、几个知识点、文档色块、几条联系; 点了进这个领域 (graph/[area].tsx)
 * 还没生成 / 生成中: 一句话 (生成要调模型, 只在网页上点; 主人在电脑上打开就能生成).
 * 参数: kb = 知识库 id, title = 知识库名.
 */

import { areaLinks, graphView } from "@askfolio/core/concept-map";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Feather } from "@expo/vector-icons";
import { Pressable, Text, useWindowDimensions, View } from "react-native";
import { Art, folio } from "@/art/art";
import { DocBars, areaColor, docsOfConcepts } from "@/features/graph/parts";
import { MiniMap } from "@/features/graph/mini-map";
import { reloadGraph, useGraph } from "@/features/graph/store";
import { useT } from "@/i18n";
import { alpha, alphas, COLUMN_MAX, font, iconSize, pressedOpacity, radius, space, typo, ui } from "@/theme";
import { listCard, Tile } from "@/ui/blocks";
import { onTile } from "@/ui/on-tile";
import { LoadState } from "@/ui/load-state";
import { RoundButton } from "@/ui/round-button";
import { Screen } from "@/ui/screen";
import { T } from "@/ui/text";

export default function GraphOverview() {
  const t = useT();
  const g = t.kb.graph;
  const { kb, title } = useLocalSearchParams<{ kb: string; title?: string }>();
  const { graph, error } = useGraph(kb);
  const [refreshing, setRefreshing] = useState(false);
  const { width } = useWindowDimensions();
  // 星团卡的宽: 页面一栏的宽减去左右边距和卡片内边距
  const mapW = Math.min(width, COLUMN_MAX) - space[5] * 2 - space[3] * 2;

  const openMap = () => router.push({ pathname: "/graph/map", params: { kb, title: title ?? "" } });
  // 显示什么: 规则在 @askfolio/core/concept-map 的 graphView (和网页一样); 手机画星团还要有主题分组
  const view = graph ? graphView(graph) : null;
  const ready = view?.kind === "ready" && graph!.communities.length > 0;
  const counts = new Map<number, number>();
  if (graph) for (const l of areaLinks(graph)) for (const a of [l.a, l.b]) counts.set(a, (counts.get(a) ?? 0) + l.n);

  return (
    <Screen
      refreshing={refreshing}
      onRefresh={() => {
        setRefreshing(true);
        void reloadGraph(kb).finally(() => setRefreshing(false));
      }}
    >
      <RoundButton icon="chevron-left" label={t.ui.back} />
      <T variant="eyebrow" style={{ marginTop: space[5], textTransform: "none" }} numberOfLines={1}>
        {t.mobile.graph.eyebrow(title ?? "", graph?.documents.length ?? 0)}
      </T>
      <T variant="display" style={{ marginTop: space[2] }}>{g.title}</T>

      {!graph && <LoadState failed={error} onRetry={() => void reloadGraph(kb)} />}
      {graph && !ready && (
        <View style={{ marginTop: space[10], alignItems: "center" }}>
          <Art name={folio("lilac", "calm")} width={96} />
          <T variant="small" style={{ marginTop: space[4], ...typo[15], textAlign: "center", maxWidth: 290 }}>
            {view?.kind === "building"
              ? g.building(graph.progress ?? null)
              : view?.kind === "none" && view.failed
                ? g.failed
                : view?.kind === "empty"
                  ? g.empty
                  : t.mobile.graph.buildOnWeb}
          </T>
        </View>
      )}

      {graph && ready && (
        <View style={{ marginTop: space[5], gap: space[4] }}>
          {/* 星团: 主题 + Folio; 第一版 (整理失败退回, 没有主题) 不画 */}
          {graph.topic ? (
            <View style={[listCard, { padding: space[3] }]}>
              <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", paddingHorizontal: space[1.5] }}>
                <View style={{ flex: 1 }}>
                  <T variant="eyebrow" style={{ textTransform: "none" }}>{t.mobile.graph.topic}</T>
                  <T variant="heading" style={{ marginTop: space[0.5] }}>{graph.topic}</T>
                </View>
                <Art name={folio("lilac", "happy")} width={40} />
              </View>
              {/* 点小星团或「放大看」: 全屏地图 (graph/map.tsx) */}
              <Pressable accessibilityRole="button" accessibilityLabel={t.mobile.graph.zoomMap} onPress={openMap} style={({ pressed }) => ({ opacity: pressed ? pressedOpacity : 1 })}>
                <MiniMap graph={graph} width={mapW} />
                <View style={{ position: "absolute", right: 0, bottom: space[1], flexDirection: "row", alignItems: "center", gap: space[1], borderRadius: radius.pill, backgroundColor: ui.fill, paddingHorizontal: space[3], paddingVertical: space[1.5] }}>
                  <Feather name="maximize-2" size={iconSize[12]} color={ui.onFill} />
                  <Text style={{ ...typo[12], fontFamily: font.medium, color: ui.onFill }}>{t.mobile.graph.zoomMap}</Text>
                </View>
              </Pressable>
            </View>
          ) : null}

          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[3] }}>
            {[...graph.communities].sort((a, b) => a.id - b.id).map((a) => {
              const ids = new Set(graph.concepts.filter((c) => c.community === a.id).map((c) => c.id));
              return (
                <Tile
                  key={a.id}
                  color={areaColor(a.id)}
                  padding={space[4]}
                  style={{ width: (Math.min(width, COLUMN_MAX) - space[5] * 2 - space[3]) / 2, minHeight: 128 }}
                  accessibilityLabel={a.title}
                  onPress={() => router.push({ pathname: "/graph/[area]", params: { area: String(a.id), kb, title: title ?? "" } })}
                >
                  <T variant="body" color={onTile.ink} numberOfLines={2} style={{ ...typo[15], fontFamily: font.medium, minHeight: typo[15].lineHeight * 2 }}>
                    {a.title}
                  </T>
                  <Text style={{ marginTop: space[2], ...typo[22], fontFamily: font.mono, color: onTile.ink }}>
                    {a.size}
                    <Text style={{ ...typo[12], fontFamily: font.regular, color: alpha(onTile.ink, alphas[60]) }}>{t.mobile.graph.conceptUnit(a.size)}</Text>
                  </Text>
                  <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: space[1.5] }}>
                    <DocBars docs={docsOfConcepts(graph, ids)} />
                    <T variant="small" color={alpha(onTile.ink, alphas[60])} style={{ ...typo[12] }}>{g.linkCount(counts.get(a.id) ?? 0)}</T>
                  </View>
                </Tile>
              );
            })}
          </View>
        </View>
      )}
    </Screen>
  );
}
