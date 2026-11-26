/**
 * 点一条联系, 从底部升起 (和网页说明卡的「联系」那一块同一套内容):
 *   两头: 本领域的知识点 —关系名↓— 别的领域的知识点 (各自写在哪个领域)
 *   为什么相连 (模型写的一句话) · 出处: 原文里的那一句 + 哪份文档哪一节 (点了打开文档并标亮那一句; 后端逐字核对过)
 *   最下面黑色按钮「在原文里看」= 第一句出处
 */

import type { KnowledgeGraph } from "@askfolio/core/api";
import { plainQuote } from "@askfolio/core/citations";
import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import { useRef } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useT } from "@/i18n";
import { alpha, alphas, border, font, iconSize, radius, space, typo, ui } from "@/theme";
import { Button } from "@/ui/button";
import { listCard } from "@/ui/blocks";
import { Sheet } from "@/ui/sheet";
import { T } from "@/ui/text";
import { areaColor, ConceptChip, docColor, docLookup, docsOfConcepts } from "./parts";

type Relation = KnowledgeGraph["relations"][number];
type Evidence = Relation["evidence"][number];

export function LinkSheet({
  graph,
  link,
  mine,
  position,
  onClose,
}: {
  graph: KnowledgeGraph;
  /** 打开的这条联系; null = 关着 */
  link: Relation | null;
  /** 从哪个领域点进来的 (这一头写在上面) */
  mine: number;
  /** 「第几条 / 和这个领域一共几条」 */
  position: { index: number; total: number };
  onClose: () => void;
}) {
  const t = useT();
  const g = t.kb.graph;
  // 关上时抽屉还要滑下去一会儿: 内容留着上一条, 不要先变空
  const kept = useRef(link);
  if (link) kept.current = link;
  const docs = docLookup(graph);
  const concept = new Map(graph.concepts.map((c) => [c.id, c]));
  const areaTitle = (id: number) => graph.communities.find((c) => c.id === id)?.title ?? "";
  const open = (e: Evidence) => {
    onClose();
    router.push({ pathname: "/document/[id]", params: { id: e.doc_id, from: String(e.char_start), to: String(e.char_end) } });
  };

  const shown = kept.current;
  const outward = shown ? concept.get(shown.source)?.community === mine : true;
  const [top, bottom] = shown ? (outward ? [shown.source, shown.target] : [shown.target, shown.source]) : ["", ""];
  const otherArea = concept.get(bottom)?.community ?? 0;
  const end = (id: string) => {
    const c = concept.get(id);
    return (
      <View style={{ flexDirection: "row", alignItems: "center", gap: space[2] }}>
        <ConceptChip name={c?.name ?? ""} docs={docsOfConcepts(graph, new Set([id]))} color={areaColor(c?.community ?? 0)} />
        <T variant="small" numberOfLines={1} style={{ flexShrink: 1, ...typo[12] }}>{areaTitle(c?.community ?? 0)}</T>
      </View>
    );
  };

  return (
    <Sheet open={link !== null} onClose={onClose} title={t.mobile.graph.linkTitle} meta={t.mobile.graph.linkMeta(position.index + 1, position.total, areaTitle(otherArea))}>
      {/* 出处多、引文长时抽屉里能滚 (抽屉最多占屏幕的 75%) */}
      {shown && (
        <ScrollView style={{ flexShrink: 1 }} showsVerticalScrollIndicator={false}>
          <View style={[listCard, { padding: space[4], gap: space[1] }]}>
            {end(top)}
            {/* 一根竖的虚线连着两头, 关系名写在旁边 (箭头朝联系的方向) */}
            <View style={{ marginLeft: space[4], paddingLeft: space[3], paddingVertical: space[1], borderLeftWidth: border.strong, borderStyle: "dashed", borderColor: alpha(ui.brand, alphas[60]) }}>
              <T variant="small" color={ui.brand} style={{ ...typo[12] }}>{`${shown.label ?? g.types[shown.type]} ${outward ? "↓" : "↑"}`}</T>
            </View>
            {end(bottom)}
          </View>

          {shown.why && (
            <>
              <T variant="eyebrow" style={{ marginTop: space[5], textTransform: "none" }}>{g.why}</T>
              <T variant="body" style={{ marginTop: space[1.5], ...typo.reading }}>{shown.why}</T>
            </>
          )}

          <T variant="eyebrow" style={{ marginTop: space[5], textTransform: "none" }}>{g.evidence}</T>
          <View style={{ marginTop: space[2], gap: space[3] }}>
            {shown.evidence.map((e) => (
              <Pressable key={`${e.section_id}-${e.char_start}`} accessibilityRole="button" onPress={() => open(e)}>
                {({ pressed }) => (
                  <View>
                    <View style={{ borderLeftWidth: border.selected, borderLeftColor: ui.brand, borderTopRightRadius: radius.sm, borderBottomRightRadius: radius.sm, backgroundColor: pressed ? ui.brandWashStrong : ui.card, padding: space[3] }}>
                      <Text style={{ ...typo.readingSmall, fontFamily: font.regular, color: ui.ink }}>{plainQuote(e.quote)}</Text>
                    </View>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: space[1.5], marginTop: space[1.5] }}>
                      <View style={{ width: 5, height: 10, borderRadius: radius.xs, backgroundColor: docColor(docs.index(e.doc_id)) }} />
                      <T variant="small" numberOfLines={1} style={{ flex: 1, ...typo[12] }}>{`${docs.name(e.doc_id)} · ${e.title}`}</T>
                      <Feather name="chevron-right" size={iconSize[16]} color={ui.graphite} />
                    </View>
                  </View>
                )}
              </Pressable>
            ))}
          </View>

          {shown.evidence[0] && (
            <View style={{ marginTop: space[6] }}>
              <Button label={g.openSource} onPress={() => open(shown.evidence[0])} />
            </View>
          )}
        </ScrollView>
      )}
    </Sheet>
  );
}
