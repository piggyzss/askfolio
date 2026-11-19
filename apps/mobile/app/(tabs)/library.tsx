/**
 * 知识库 (设计稿 apps/mobile/design/library.png):
 *   页面头部: 几个知识库 · 几个文件 → 「Library」→ 灰色副标题, 右上角黄色 Folio
 *   每个知识库一张索引卡: 名字, 一句描述, 叠在一起的彩色小文档 (每份文档一个, 最多 4 个) + 文件数 (还在处理就写「处理中」), 右边 PRIVATE / PUBLIC
 *   点一张卡: 进这个知识库 (文档列表 + 上传, app/kb/[id].tsx)
 *   最下面虚线框「New knowledge base」(从底部滑上来新建, 见 app/new-library.tsx)
 */

import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useLibraries } from "@/features/libraries/use-libraries";
import { useT } from "@/i18n";
import { font, ui } from "@/theme";
import { ART_COLORS, DocIcon, IndexCard, PageHeader } from "@/ui/paper";
import { EmptyState } from "@/ui/empty";
import { T } from "@/ui/text";

export default function Library() {
  const t = useT();
  const l = t.mobile.library;
  const insets = useSafeAreaInsets();
  const { items, error, refreshing, refresh } = useLibraries({ withDocuments: true });
  const files = items?.reduce((sum, i) => sum + i.kb.document_count, 0) ?? 0;

  return (
    <ScrollView
      style={{ backgroundColor: ui.paper }}
      contentContainerStyle={{ paddingTop: insets.top + 8, paddingHorizontal: 22, paddingBottom: 40 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={ui.brand} />}
    >
      <PageHeader eyebrow={items ? l.eyebrow(items.length, files) : " "} title={l.title} greet={l.greet} folioColor={items?.length === 0 ? undefined : "butter"} />

      {error && !items && <T variant="small" style={{ marginTop: 30, textAlign: "center" }}>{t.mobile.home.loadFailed}</T>}

      <View style={{ marginTop: items?.length === 0 ? 0 : 34, gap: 24 }}>
        {items?.map(({ kb, documents }, i) => {
          const color = ART_COLORS[i % ART_COLORS.length];
          const indexing = documents.some((d) => d.status === "pending" || d.status === "processing");
          return (
            <Pressable key={kb.id} accessibilityRole="button" onPress={() => router.push({ pathname: "/kb/[id]", params: { id: kb.id } })}>
            <IndexCard tab={ui.tab[color]}>
              <T variant="body" numberOfLines={1} style={{ fontSize: 17, fontFamily: font.medium, letterSpacing: -0.2 }}>{kb.name}</T>
              {kb.description ? <T variant="small" numberOfLines={2} style={{ marginTop: 3, lineHeight: 19 }}>{kb.description}</T> : null}
              <View style={{ marginTop: 14, flexDirection: "row", alignItems: "center" }}>
                {documents.length > 0 ? (
                  <View style={{ flexDirection: "row", marginRight: 10 }}>
                    {documents.slice(0, 4).map((d, j) => (
                      <View key={d.id} style={{ marginLeft: j ? -8 : 0, transform: [{ rotate: `${[0, 6, -5, 4][j]}deg` }] }}>
                        <DocIcon color={ui.art[ART_COLORS[(i + j) % ART_COLORS.length]]} width={24} lines={false} outline="#ffffff" />
                      </View>
                    ))}
                  </View>
                ) : null}
                <T variant="small">
                  {documents.length ? l.files(kb.document_count) : l.empty}
                  {indexing ? ` · ${l.indexing}` : ""}
                </T>
                <View style={{ marginLeft: "auto", paddingVertical: 3, paddingHorizontal: 8, borderRadius: 999, backgroundColor: ui.paper }}>
                  <T variant="eyebrow" style={{ fontSize: 10 }}>{kb.visibility === "public" ? t.kb.form.public.label : t.kb.form.private.label}</T>
                </View>
              </View>
            </IndexCard>
            </Pressable>
          );
        })}

        {items?.length === 0 && (
          <EmptyState art="newFolder" title={t.mobile.empty.library.title} body={t.mobile.empty.library.body} action={t.kb.create.button} onAction={() => router.push("/new-library")} step={0} />
        )}

        {!!items?.length && (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push("/new-library")}
            style={({ pressed }) => ({ height: 62, borderRadius: 12, borderWidth: 1.5, borderStyle: "dashed", borderColor: "#d8d5ce", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, opacity: pressed ? 0.6 : 1 })}
          >
            <Feather name="plus" size={16} color={ui.graphite} />
            <T variant="body" color={ui.graphite} style={{ fontSize: 14.5 }}>{t.kb.create.button}</T>
          </Pressable>
        )}
      </View>
    </ScrollView>
  );
}
