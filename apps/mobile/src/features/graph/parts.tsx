/**
 * 知识点图谱 (手机端) 的小零件. 颜色和网页同一套: 领域 = 插画色的粉彩底, 文档 = 插画色加深一点的小色块
 * (网页 apps/web/src/features/knowledge-base/components/concept-map/colors.ts).
 *   areaColor   第几个领域用哪种插画色 (手机的方块只有五种, 第六个领域起循环)
 *   DocBars     出现在哪几份文档的小色块
 *   ConceptChip 知识点胶囊: 前面是文档色块
 *   LinkCard    一条联系一张白卡: 本领域的知识点 —关系名→ 别的领域的知识点, 下面一行是对方的领域
 */

import type { KnowledgeGraph } from "@askfolio/core/api";
import { Pressable, Text, View } from "react-native";
import type { FolioColor } from "@/art/art";
import { alpha, alphas, border, font, mix, pressedOpacity, radius, space, typo, ui } from "@/theme";
import { listCard, tint } from "@/ui/blocks";
import { ART_COLORS } from "@/ui/marks";
import { onTile } from "@/ui/on-tile";
import { T } from "@/ui/text";

type Relation = KnowledgeGraph["relations"][number];

export const areaColor = (id: number): FolioColor => ART_COLORS[((id % ART_COLORS.length) + ART_COLORS.length) % ART_COLORS.length];

const DOC_ART = ["lilac", "peach", "sky", "mint", "coral", "butter"] as const;
export const docColor = (i: number) => mix(ui.art[DOC_ART[i % DOC_ART.length]], ui.ink, 0.7);

/** 文档序号 (颜色) 和名字 */
export function docLookup(graph: KnowledgeGraph) {
  const index = new Map(graph.documents.map((d, i) => [d.id, i]));
  const name = new Map(graph.documents.map((d) => [d.id, d.name]));
  return { index: (id: string) => index.get(id) ?? 0, name: (id: string) => name.get(id) ?? "" };
}

/** 一个知识点 / 一个领域出现在哪几份文档 (文档序号) */
export function docsOfConcepts(graph: KnowledgeGraph, ids: Set<string>) {
  const { index } = docLookup(graph);
  return [...new Set(graph.concepts.filter((c) => ids.has(c.id)).flatMap((c) => c.mentions.map((m) => index(m.doc_id))))].sort((a, b) => a - b);
}

export function DocBars({ docs }: { docs: number[] }) {
  return (
    <View style={{ flexDirection: "row", gap: space[0.5] }}>
      {docs.map((d) => (
        <View key={d} style={{ width: 5, height: 10, borderRadius: radius.xs, backgroundColor: docColor(d) }} />
      ))}
    </View>
  );
}

/** 知识点胶囊. color = 领域底色 (联系卡里用), 不传就是白底 (领域方块里用) */
export function ConceptChip({ name, docs, color, onPress }: { name: string; docs: number[]; color?: FolioColor; onPress?: () => void }) {
  return (
    <Pressable
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: space[1.5],
        alignSelf: "flex-start",
        maxWidth: "100%",
        borderRadius: radius.pill,
        paddingHorizontal: space[3],
        paddingVertical: space[1.5],
        backgroundColor: color ? tint(color, 0.6) : onTile.card,
        opacity: pressed ? pressedOpacity : 1,
      })}
    >
      <DocBars docs={docs} />
      <Text numberOfLines={1} style={{ flexShrink: 1, ...typo[13], fontFamily: font.regular, color: onTile.ink }}>
        {name}
      </Text>
    </Pressable>
  );
}

/**
 * 一条联系: 本领域的知识点在左, 对方在右, 中间一根虚线, 关系名写在线上 (箭头朝联系的方向).
 * 两个名字都长时放不下一行: 右边那个换到下一行靠右.
 */
export function LinkCard({
  graph,
  r,
  mine,
  onPress,
}: {
  graph: KnowledgeGraph;
  r: Relation;
  /** 本领域是哪个 (决定哪头在左) */
  mine: number;
  onPress: () => void;
}) {
  const concept = new Map(graph.concepts.map((c) => [c.id, c]));
  const outward = concept.get(r.source)?.community === mine;
  const [left, right] = outward ? [r.source, r.target] : [r.target, r.source];
  const otherArea = concept.get(right)?.community ?? 0;
  const area = graph.communities.find((c) => c.id === otherArea);
  const chip = (id: string) => <ConceptChip name={concept.get(id)?.name ?? ""} docs={docsOfConcepts(graph, new Set([id]))} color={areaColor(concept.get(id)?.community ?? 0)} />;
  const label = r.label ? (outward ? `${r.label} →` : `← ${r.label}`) : outward ? "→" : "←";
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [listCard, { padding: space[3], opacity: pressed ? pressedOpacity : 1 }]}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", rowGap: space[1.5] }}>
        {chip(left)}
        <View style={{ flexGrow: 1, minWidth: 64, flexDirection: "row", alignItems: "center", paddingHorizontal: space[1.5] }}>
          <View style={{ flex: 1, borderTopWidth: border.strong, borderStyle: "dashed", borderColor: alpha(ui.brand, alphas[60]) }} />
          <T variant="small" color={ui.brand} style={{ ...typo[12], paddingHorizontal: space[1] }}>{label}</T>
          <View style={{ flex: 1, borderTopWidth: border.strong, borderStyle: "dashed", borderColor: alpha(ui.brand, alphas[60]) }} />
        </View>
        <View style={{ marginLeft: "auto" }}>{chip(right)}</View>
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: space[1], marginTop: space[1.5] }}>
        <View style={{ width: 6, height: 6, borderRadius: radius.pill, backgroundColor: ui.art[areaColor(otherArea)] }} />
        <T variant="small" style={{ ...typo[12] }}>{area?.title ?? ""}</T>
      </View>
    </Pressable>
  );
}
