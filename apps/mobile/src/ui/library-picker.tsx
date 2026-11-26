/**
 * 知识库切换 (学习、提问、知识库标签三页共用): 在标题下面 (ui/tab-header.tsx 的 library), 一个很淡的灰底胶囊 (不加边框, 高 28):
 *   白色小圆里一个淡色 Folio 当「头像」+ 墨色知识库名 + 小 ▾ (2026-11-26 方案 T4; 灰色小字、白色胶囊、淡紫胶囊等都试过),
 * 点了从底部滑上来一张列表 (共用的 Sheet; 每个知识库一行: 文件夹插画 + 名字 + 几份文档 + 选中打勾).
 * 列表最下面一个黑色大按钮「+ 新建知识库」: 抽屉收起后再去新建页 (不和抽屉叠在一起). 三页都有, 页面上不单独放新建.
 * 选了就写进三页共用的当前知识库 (features/libraries/current.ts).
 */

import type { KnowledgeBase } from "@askfolio/core/api";
import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import { useRef, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Art, folder } from "@/art/art";
import { setCurrentLibrary } from "@/features/libraries/current";
import type { LibraryData } from "@/features/libraries/store";
import { useT } from "@/i18n";
import { alpha, alphas, font, iconSize, pressedOpacity, radius, space, typo, ui } from "@/theme";
import { listCard, selectable } from "./blocks";
import { Button } from "./button";
import { ART_COLORS } from "./marks";
import { PaleFolio } from "./pale-folio";
import { Item } from "./motion";
import { Sheet } from "./sheet";
import { T } from "./text";

export function LibraryPicker({ libraries, current }: { libraries: LibraryData[]; current: KnowledgeBase | null }) {
  const t = useT();
  const l = t.mobile.library;
  const [open, setOpen] = useState(false);
  const creating = useRef(false);
  if (!current) return null;
  const color = ART_COLORS[Math.max(0, libraries.findIndex((x) => x.kb.id === current.id)) % ART_COLORS.length];
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${l.switchTo}: ${current.name}`}
        onPress={() => setOpen(true)}
        hitSlop={8}
        style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: space[1.5], height: 28, paddingLeft: space[1], paddingRight: space[2], borderRadius: radius.pill, backgroundColor: alpha(ui.ink, pressed ? alphas[8] : alphas[4]) })}
      >
        {/* 左边白色小圆里一个淡色的 Folio 当这个知识库的「头像」(颜色和知识库卡片一样) */}
        <View style={{ width: 20, height: 20, borderRadius: radius.pill, backgroundColor: ui.card, alignItems: "center", justifyContent: "center" }}>
          <PaleFolio color={color} size={11} />
        </View>
        <T variant="small" color={ui.ink} numberOfLines={1} style={{ maxWidth: 220, fontFamily: font.medium, ...typo[13] }}>{current.name}</T>
        <Feather name="chevron-down" size={iconSize[12]} color={ui.graphite} />
      </Pressable>

      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={l.switchTo}
        onClosed={() => {
          if (!creating.current) return;
          creating.current = false;
          router.push("/new-library");
        }}
      >
        <ScrollView contentContainerStyle={{ gap: space[2] }}>
          {libraries.map((x, i) => {
            const on = x.kb.id === current.id;
            return (
              <Item key={x.kb.id} index={i}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                onPress={() => {
                  setCurrentLibrary(x.kb.id);
                  setOpen(false);
                }}
                style={({ pressed }) => ({ ...listCard, flexDirection: "row", alignItems: "center", gap: space[3], padding: space[3], ...selectable(on), opacity: pressed ? pressedOpacity : 1 })}
              >
                <Art name={folder("lilac", x.kb.document_count)} width={44} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <T variant="body" numberOfLines={1} style={{ fontFamily: font.medium }}>{x.kb.name}</T>
                  <T variant="small" style={{ ...typo[12] }}>{l.carouselDocs(x.kb.document_count)}</T>
                </View>
                {on && <Feather name="check" size={iconSize[16]} color={ui.brand} />}
              </Pressable>
              </Item>
            );
          })}
          {/* 最下面一个黑色大按钮「+ 新建知识库」: 三个标签页的切换抽屉都有, 页面上不单独放新建. 点了抽屉先收起, 再去新建页 */}
          <View style={{ marginTop: space[2] }}>
            <Button
              label={t.kb.create.button}
              height={50}
              leading={<Feather name="plus" size={iconSize[16]} color={ui.onFill} />}
              onPress={() => {
                creating.current = true;
                setOpen(false);
              }}
            />
          </View>
        </ScrollView>
      </Sheet>
    </>
  );
}
