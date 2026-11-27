/**
 * 知识点图谱 · 一个领域 (手机端; 网页卡片模式的领域视图 + 说明卡的「领域介绍」). 从全图的领域方块点进来.
 *   头部      返回 + 「领域 · 几个知识点」+ 领域名
 *   领域方块  这个领域的底色: 介绍、来自哪几份文档、知识点标签 (先放 12 个, 「+N」展开全部)
 *   联系      和别的领域的每一条联系一张白卡 (features/graph/parts.tsx 的 LinkCard); 点了从底部升起这条联系的出处;
 *             标题旁「在图上看」进这一团的联系图 (graph/cluster.tsx)
 * 参数: area = 领域 id, kb = 知识库 id, title = 知识库名.
 */

import { linksOfArea, weight } from "@askfolio/core/concept-map";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { LinkSheet } from "@/features/graph/link-sheet";
import { areaColor, ConceptChip, DocBars, docLookup, docsOfConcepts, LinkCard } from "@/features/graph/parts";
import { reloadGraph, useGraph } from "@/features/graph/store";
import { useT } from "@/i18n";
import { alpha, alphas, font, pressedOpacity, radius, space, typo, ui } from "@/theme";
import { Tile } from "@/ui/blocks";
import { onTile } from "@/ui/on-tile";
import { LoadState } from "@/ui/load-state";
import { RoundButton } from "@/ui/round-button";
import { Screen } from "@/ui/screen";
import { T } from "@/ui/text";

const FIRST_CHIPS = 12;

export default function GraphArea() {
  const t = useT();
  const g = t.kb.graph;
  const params = useLocalSearchParams<{ area: string; kb: string }>();
  const id = Number(params.area);
  const { graph, error } = useGraph(params.kb, { refresh: false });
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState<number | null>(null); // 打开的联系是 links 里的第几条

  const area = graph?.communities.find((c) => c.id === id);
  if (!graph || !area) {
    return (
      <Screen>
        <RoundButton icon="chevron-left" label={t.ui.back} />
        {!graph && <LoadState failed={error} onRetry={() => void reloadGraph(params.kb)} />}
      </Screen>
    );
  }
  const members = graph.concepts
    .filter((c) => c.community === id && !c.hub)
    .sort((a, b) => weight(b) - weight(a));
  const docs = docLookup(graph);
  const docIds = [...new Set(members.flatMap((c) => c.mentions.map((m) => m.doc_id)))];
  const links = linksOfArea(graph, id);
  const shown = all ? members : members.slice(0, FIRST_CHIPS);

  return (
    <Screen>
      <RoundButton icon="chevron-left" label={t.ui.back} />
      <T variant="eyebrow" style={{ marginTop: space[5], textTransform: "none" }}>{t.mobile.graph.areaEyebrow(area.size)}</T>
      <T variant="display" style={{ marginTop: space[2] }}>{area.title}</T>

      <Tile color={areaColor(id)} padding={space[5]} style={{ marginTop: space[5] }}>
        {area.summary ? <T variant="body" color={onTile.ink} style={{ ...typo.reading }}>{area.summary}</T> : null}
        <View style={{ marginTop: space[2], gap: space[1] }}>
          {docIds.map((d) => (
            <View key={d} style={{ flexDirection: "row", alignItems: "center", gap: space[1.5] }}>
              <DocBars docs={[docs.index(d)]} />
              <T variant="small" numberOfLines={1} color={alpha(onTile.ink, alphas[60])} style={{ flex: 1, ...typo[12] }}>{docs.name(d)}</T>
            </View>
          ))}
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[1.5], marginTop: space[3] }}>
          {shown.map((c) => (
            <ConceptChip key={c.id} name={c.name} docs={docsOfConcepts(graph, new Set([c.id]))} />
          ))}
          {!all && members.length > FIRST_CHIPS && (
            <Pressable
              accessibilityRole="button"
              onPress={() => setAll(true)}
              style={{ borderRadius: radius.pill, paddingHorizontal: space[3], paddingVertical: space[1.5], backgroundColor: alpha(onTile.card, alphas[60]) }}
            >
              <Text style={{ ...typo[13], fontFamily: font.regular, color: onTile.graphite }}>{`+${members.length - FIRST_CHIPS}`}</Text>
            </Pressable>
          )}
        </View>
      </Tile>

      <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", marginTop: space[6], marginBottom: space[3] }}>
        <T variant="section">{g.linkedAreas}</T>
        {/* 在图上看: 这一团的联系图 (graph/cluster.tsx) */}
        {links.length > 0 && (
          <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: "/graph/cluster", params: { kb: params.kb, area: String(id) } })}>
            {({ pressed }) => <T variant="small" color={ui.brand} style={{ ...typo[13], opacity: pressed ? pressedOpacity : 1 }}>{`${t.mobile.graph.onMap} ›`}</T>}
          </Pressable>
        )}
      </View>
      {links.length === 0 ? (
        <T variant="small">{t.mobile.graph.noLinks}</T>
      ) : (
        <View style={{ gap: space[2] }}>
          {links.map(({ r, i }, k) => (
            <LinkCard key={i} graph={graph} r={r} mine={id} onPress={() => setOpen(k)} />
          ))}
        </View>
      )}

      <LinkSheet graph={graph} link={open === null ? null : (links[open]?.r ?? null)} mine={id} position={{ index: open ?? 0, total: links.length }} onClose={() => setOpen(null)} />
    </Screen>
  );
}
