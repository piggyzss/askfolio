/**
 * 公共知识库在手机上的几个零件 (2026-12-01 作者选定的设计稿, docs/ideas/rag/web-docs-source.md「手机上的入口」):
 *   PublicPill   「公共 · MIT」等宽小字胶囊, 淡天蓝底
 *   BookAvatar   彩色圆角方块里一本翻开的书 (私有库是文件夹插画): 切换抽屉、目录里每一行的头像
 *   BrowseCard   「浏览公共知识库」淡天蓝卡 (左边三本小书叠在一起 + 一行例子 + 箭头): 切换抽屉里两组的下面
 *   SourceCard   选中公共库时知识库标签上的来源卡片: 由 Askfolio 维护、来源 (点开原网站)、版本、许可证、更新日期、只读说明.
 *                代替用户知识库里的上传 / 拍照 / 网页三个入口
 */

import type { CatalogInfo } from "@askfolio/core/api";
import { formatCalendarDate, urlHost } from "@askfolio/core/format";
import { Feather } from "@expo/vector-icons";
import { Linking, Pressable, Text, View } from "react-native";
import { useLocale, useT } from "@/i18n";
import { alpha, alphas, border, font, iconSize, pressedOpacity, radius, space, typo, ui } from "@/theme";
import { listCard } from "@/ui/blocks";
import { ART_COLORS } from "@/ui/marks";
import { T } from "@/ui/text";

/** 按名字挑一个插画色 (同一个库每次一样) */
export function bookColor(name: string): string {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return ui.art[ART_COLORS[Math.abs(h) % ART_COLORS.length]];
}

export function PublicPill({ license }: { license: string }) {
  const t = useT().publicLibraries;
  return (
    <View style={{ alignSelf: "flex-start", paddingHorizontal: space[1.5], paddingVertical: space[0.5], borderRadius: radius.pill, backgroundColor: alpha(ui.art.sky, alphas[30]) }}>
      <Text style={{ fontFamily: font.mono, ...typo[11], color: ui.ink, letterSpacing: 0.5 }}>{t.badge(license).toUpperCase()}</Text>
    </View>
  );
}

export function BookAvatar({ name, size = 44 }: { name: string; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: radius.md, backgroundColor: alpha(bookColor(name), alphas[45]), alignItems: "center", justifyContent: "center" }}>
      <Feather name="book-open" size={iconSize[20]} color={ui.ink} />
    </View>
  );
}

export function BrowseCard({ onPress }: { onPress: () => void }) {
  const t = useT().publicLibraries;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t.browse}
      onPress={onPress}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: space[3], padding: space[3], borderRadius: radius.lg, backgroundColor: alpha(ui.art.sky, alphas[30]), opacity: pressed ? pressedOpacity : 1 })}
    >
      <View style={{ flexDirection: "row" }}>
        {[ui.art.lilac, ui.art.mint, ui.art.peach].map((c, i) => (
          <View
            key={c}
            style={{ marginLeft: i ? -space[3] : undefined, width: 30, height: 30, borderRadius: radius.pill, backgroundColor: c, borderWidth: border.strong, borderColor: ui.card, alignItems: "center", justifyContent: "center" }}
          >
            <Feather name="book-open" size={iconSize[12]} color={ui.ink} />
          </View>
        ))}
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <T variant="body" style={{ fontFamily: font.medium }}>{t.browse}</T>
        <T variant="small" numberOfLines={1} style={{ ...typo[12] }}>{t.browseHint}</T>
      </View>
      <Feather name="chevron-right" size={iconSize[20]} color={ui.ink} />
    </Pressable>
  );
}

export function SourceCard({ name, catalog }: { name: string; catalog: CatalogInfo }) {
  const t = useT().publicLibraries;
  const locale = useLocale();
  const rows: [string, string, string | null][] = [
    [t.source, urlHost(catalog.source_url), catalog.source_url],
    [t.version, catalog.version, null],
    [t.license, catalog.license, catalog.license_url],
    [t.updated, formatCalendarDate(catalog.checked_at, locale), null],
  ];
  return (
    <View style={{ ...listCard, padding: space[4], gap: space[2] }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space[2], marginBottom: space[1] }}>
        <PublicPill license={catalog.license} />
        <T variant="small" style={{ ...typo[12] }}>{t.maintained}</T>
      </View>
      {rows.map(([label, value, href]) => (
        <View key={label} style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <T variant="small">{label}</T>
          {href ? (
            <Pressable accessibilityRole="link" onPress={() => Linking.openURL(href)} hitSlop={8} style={{ flexDirection: "row", alignItems: "center", gap: space[1] }}>
              <T variant="small" color={ui.ink} style={{ fontFamily: font.medium }}>{value}</T>
              <Feather name="external-link" size={iconSize[12]} color={ui.brand} />
            </Pressable>
          ) : (
            <T variant="small" color={ui.ink}>{value}</T>
          )}
        </View>
      ))}
      {!!catalog.attribution && <T variant="small" style={{ marginTop: space[1], ...typo[12] }}>{catalog.attribution}</T>}
      {catalog.share_alike && <T variant="small" style={{ ...typo[12] }}>{t.shareAlike(name, catalog.license)}</T>}
      <T variant="small" style={{ ...typo[12] }}>{t.readOnly}</T>
    </View>
  );
}
