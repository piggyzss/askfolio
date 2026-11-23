/**
 * 知识库切换 (学习、提问、书架三页共用): 右上角一个白色胶囊 (小文档图标 + 知识库名 + 下箭头),
 * 点了从底部滑上来一张列表 (每个知识库一行: 文件夹插画 + 名字 + 几份文档 / 掌握几节 + 选中打勾).
 * 只有书架传 onCreate: 列表最下面多一个虚线的「新建知识库」.
 * 选了就写进三页共用的当前知识库 (features/libraries/current.ts).
 */

import type { KnowledgeBase } from "@askfolio/core/api";
import { Feather } from "@expo/vector-icons";
import { useState } from "react";
import { Modal, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Art, folder } from "@/art/art";
import { setCurrentLibrary } from "@/features/libraries/current";
import type { LibraryData } from "@/features/libraries/store";
import { useT } from "@/i18n";
import { alpha, font, ui } from "@/theme";
import { listCard, selectable } from "./blocks";
import { ART_COLORS, DocIcon } from "./marks";
import { T } from "./text";

export function LibraryPicker({ libraries, current, onCreate }: { libraries: LibraryData[]; current: KnowledgeBase | null; onCreate?: () => void }) {
  const t = useT();
  const l = t.mobile.library;
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  if (!current) return null;
  const color = ART_COLORS[Math.max(0, libraries.findIndex((x) => x.kb.id === current.id)) % ART_COLORS.length];
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${l.switchTo}: ${current.name}`}
        onPress={() => setOpen(true)}
        style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 7, height: 38, paddingLeft: 12, paddingRight: 13, borderRadius: 999, backgroundColor: ui.card, borderWidth: 1, borderColor: ui.line, opacity: pressed ? 0.7 : 1 })}
      >
        <DocIcon color={ui.art[color]} width={11} lines={false} />
        <T variant="small" color={ui.ink} numberOfLines={1} style={{ maxWidth: 150, fontFamily: font.medium }}>{current.name}</T>
        <Feather name="chevron-down" size={14} color={ui.graphite} />
      </Pressable>

      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: alpha(ui.ink, 0.3) }} onPress={() => setOpen(false)} />
        <View style={{ maxHeight: "75%", backgroundColor: ui.paper, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 20, paddingBottom: insets.bottom + 20 }}>
          <T variant="heading" style={{ marginBottom: 12 }}>{l.switchTo}</T>
          <ScrollView contentContainerStyle={{ gap: 10 }}>
            {libraries.map((x) => {
              const on = x.kb.id === current.id;
              return (
                <Pressable
                  key={x.kb.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  onPress={() => {
                    setCurrentLibrary(x.kb.id);
                    setOpen(false);
                  }}
                  style={({ pressed }) => ({ ...listCard, flexDirection: "row", alignItems: "center", gap: 12, padding: 12, ...selectable(on), opacity: pressed ? 0.8 : 1 })}
                >
                  <Art name={folder("lilac", x.kb.document_count)} width={44} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <T variant="body" numberOfLines={1} style={{ fontFamily: font.medium }}>{x.kb.name}</T>
                    <T variant="small" style={{ fontSize: 12 }}>{l.shelfMeta(x.kb.document_count, x.learn.known, x.learn.total)}</T>
                  </View>
                  {on && <Feather name="check" size={16} color={ui.brand} />}
                </Pressable>
              );
            })}
            {onCreate && (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setOpen(false);
                  onCreate();
                }}
                style={({ pressed }) => ({ height: 50, borderRadius: 22, borderWidth: 1.5, borderStyle: "dashed", borderColor: ui.lineStrong, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, opacity: pressed ? 0.6 : 1 })}
              >
                <Feather name="plus" size={15} color={ui.graphite} />
                <T variant="body" color={ui.graphite} style={{ fontSize: 14 }}>{t.kb.create.button}</T>
              </Pressable>
            )}
          </ScrollView>
        </View>
      </Modal>
    </>
  );
}
