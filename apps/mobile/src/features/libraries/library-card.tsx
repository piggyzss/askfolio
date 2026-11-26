/**
 * 知识库标签: 当前这个知识库的一张卡 (整行宽的长方形; 2026-11-26 代替横滑的一排卡片, 切换改成标题下面的小切换入口).
 * 样子沿用横滑卡片的手法 (网页 Learn「你的文档」卡片):
 *   白卡 + 细边; 右上角一块斜着的淡色色块, 上面站着一个淡色的大 Folio (颜色按知识库的顺序轮流)
 *   左边: 知识库名 → 灰色小字的简介 (有才显示, 最多两行, 多了省略号) → 底部等宽大数字「3 份文档」+ 一行小字
 *         (有在处理的说「1 份处理中」, 否则「共 2.4 MB」; 只说文件, 学得怎么样在学习页)
 *   右上角「···」: 半透明白底小圆钮, 点了从底部抽屉里选编辑 / 删除 (ui/menu-sheet.tsx, 由页面传 onMore)
 */

import { formatBytes } from "@askfolio/core/format";
import { Feather } from "@expo/vector-icons";
import { Pressable, Text, View } from "react-native";
import type { FolioColor } from "@/art/art";
import type { LibraryData } from "@/features/libraries/store";
import { useT } from "@/i18n";
import { alpha, alphas, border, font, iconSize, mix, radius, space, typo, ui } from "@/theme";
import { ART_COLORS } from "@/ui/marks";
import { PaleFolio } from "@/ui/pale-folio";
import { T } from "@/ui/text";


/** 第 i 个知识库的颜色: 和切换入口的头像同一套轮换 (ui/marks.tsx 的 ART_COLORS) */
export function libraryColor(i: number): FolioColor {
  return ART_COLORS[i % ART_COLORS.length];
}

export function LibraryCard({ library, color, onMore }: { library: LibraryData; color: FolioColor; onMore: () => void }) {
  const l = useT().mobile.library;
  const { kb, documents } = library;
  const count = kb.document_count;
  const processing = documents.filter((d) => d.status === "pending" || d.status === "processing").length;
  const size = documents.reduce((sum, d) => sum + d.size_bytes, 0);
  const sub = processing ? l.carouselProcessing(processing) : count ? l.carouselSize(formatBytes(size)) : " ";
  return (
    <View style={{ minHeight: 148, borderRadius: radius.xl, backgroundColor: ui.card, borderWidth: border.hair, borderColor: ui.line, overflow: "hidden", padding: space[4] }}>
      {/* 右上角: 斜着的淡色色块 + 淡色的大 Folio */}
      <View pointerEvents="none" style={{ position: "absolute", right: -24, top: -18, width: 128, height: 140, borderRadius: radius.xl, backgroundColor: mix(ui.art[color], ui.card, 0.16), transform: [{ rotate: "-12deg" }] }} />
      <View pointerEvents="none" style={{ position: "absolute", right: 30, top: 26, transform: [{ rotate: "-8deg" }] }}>
        <PaleFolio color={color} size={62} />
      </View>
      {/* 「···」: 编辑 / 删除 */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={l.kbActions(kb.name)}
        hitSlop={8}
        onPress={onMore}
        style={({ pressed }) => ({ position: "absolute", top: space[3], right: space[3], width: 30, height: 30, borderRadius: radius.pill, backgroundColor: alpha(ui.card, pressed ? alphas[90] : alphas[75]), alignItems: "center", justifyContent: "center" })}
      >
        <Feather name="more-horizontal" size={iconSize[16]} color={ui.graphite} />
      </Pressable>

      {/* 左边的字: 宽度让开右边的插画 */}
      <View style={{ width: "62%" }}>
        <T variant="section" numberOfLines={2}>{kb.name}</T>
        {!!kb.description && (
          <T variant="small" numberOfLines={2} style={{ marginTop: space[1], ...typo[13] }}>{kb.description}</T>
        )}
      </View>
      <View style={{ marginTop: "auto", paddingTop: space[3] }}>
        <Text style={{ fontFamily: font.mono, ...typo[22], color: ui.ink }}>
          {count}
          <Text style={{ fontFamily: font.regular, ...typo[12], color: ui.soft }}>{l.carouselUnit(count)}</Text>
        </Text>
        <T variant="small" style={{ marginTop: space[0.5], ...typo[12] }}>{sub}</T>
      </View>
    </View>
  );
}
