/**
 * 知识库切换 (学习、提问、知识库标签三页共用): 在标题下面 (ui/tab-header.tsx 的 library), 一个很淡的灰底胶囊 (不加边框, 高 28):
 *   白色小圆里一个淡色 Folio 当「头像」+ 墨色知识库名 + 小 ▾ (2026-11-26 方案 T4; 灰色小字、白色胶囊、淡紫胶囊等都试过),
 * 点了从底部滑上来一张列表 (共用的 Sheet; 每个知识库一行: 文件夹插画 + 名字 + 几份文档 + 选中打勾).
 * 列表最下面一个黑色大按钮「+ 新建知识库」: 抽屉收起后再去新建页 (不和抽屉叠在一起). 三页都有, 页面上不单独放新建.
 * 选了就写进三页共用的当前知识库 (features/libraries/current.ts).
 * 添加了公共知识库时分两组 (2026-12-01 定稿: 方案 A 的分组 + 方案 C 的浏览卡): 小标题「我的知识库」「公共知识库」,
 * 公共库的头像是彩色方块里一本翻开的书, 下面一行「312 页 · MIT」; 两组下面一张淡天蓝的「浏览公共知识库」卡, 再下面才是新建.
 * 一个公共库都没添加时不显示小标题, 只多一张浏览卡.
 */

import type { KnowledgeBase } from "@askfolio/core/api";
import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import { useRef, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Art, folder } from "@/art/art";
import { useFeatures } from "@/features/app-config/app-config";
import { setCurrentLibrary } from "@/features/libraries/current";
import type { LibraryData } from "@/features/libraries/store";
import { useT } from "@/i18n";
import { alpha, alphas, font, iconSize, pressedOpacity, radius, space, typo, ui } from "@/theme";
import { BookAvatar, BrowseCard } from "@/features/libraries/public";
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
  // 抽屉收起后要去哪 (新建页 / 公共库目录): 不和抽屉叠在一起
  const next = useRef<"/new-library" | "/public-libraries" | null>(null);
  const browse = useFeatures().public_libraries;
  const p = t.publicLibraries;
  if (!current) return null;
  const color = ART_COLORS[Math.max(0, libraries.findIndex((x) => x.kb.id === current.id)) % ART_COLORS.length];
  const mine = libraries.filter((x) => !x.kb.catalog);
  const added = libraries.filter((x) => x.kb.catalog);
  const hasPublic = added.length > 0;
  const groups = [
    { key: "mine", items: mine },
    { key: "public", items: added },
  ].filter((g) => g.items.length > 0);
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
          {current.catalog ? <Feather name="book-open" size={iconSize[10]} color={ui.ink} /> : <PaleFolio color={color} size={11} />}
        </View>
        <T variant="small" color={ui.ink} numberOfLines={1} style={{ maxWidth: 220, fontFamily: font.medium, ...typo[13] }}>{current.name}</T>
        <Feather name="chevron-down" size={iconSize[12]} color={ui.graphite} />
      </Pressable>

      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={l.switchTo}
        onClosed={() => {
          const to = next.current;
          next.current = null;
          if (to) router.push(to);
        }}
      >
        <ScrollView contentContainerStyle={{ gap: space[2] }}>
          {groups.map((group) => (
            <View key={group.key} style={{ gap: space[2] }}>
              {hasPublic && <T variant="eyebrow" style={{ marginTop: space[2] }}>{group.key === "mine" ? p.groupMine : p.groupPublic}</T>}
              {group.items.map((x, i) => {
                const on = x.kb.id === current.id;
                const pub = x.kb.catalog;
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
                    {pub ? <BookAvatar name={x.kb.name} /> : <Art name={folder("lilac", x.kb.document_count)} width={44} />}
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <T variant="body" numberOfLines={1} style={{ fontFamily: font.medium }}>{x.kb.name}</T>
                      <T variant="small" style={{ ...typo[12] }}>
                        {pub ? `${p.pages(x.kb.document_count)} · ${pub.license}` : l.carouselDocs(x.kb.document_count)}
                      </T>
                    </View>
                    {on && <Feather name="check" size={iconSize[16]} color={ui.brand} />}
                  </Pressable>
                  </Item>
                );
              })}
            </View>
          ))}
          {/* 浏览公共知识库: 抽屉收起后再去目录页 (后端开关 features.public_libraries 关着时不显示) */}
          {browse && (
            <View style={{ marginTop: space[1] }}>
              <BrowseCard
                onPress={() => {
                  next.current = "/public-libraries";
                  setOpen(false);
                }}
              />
            </View>
          )}
          {/* 最下面一个黑色大按钮「+ 新建知识库」: 三个标签页的切换抽屉都有, 页面上不单独放新建. 点了抽屉先收起, 再去新建页 */}
          <View style={{ marginTop: space[2] }}>
            <Button
              label={t.kb.create.button}
              height={50}
              leading={<Feather name="plus" size={iconSize[16]} color={ui.onFill} />}
              onPress={() => {
                next.current = "/new-library";
                setOpen(false);
              }}
            />
          </View>
        </ScrollView>
      </Sheet>
    </>
  );
}
