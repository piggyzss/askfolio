/**
 * 「彩色方块 + Folio 陪你学」的共用零件 (理由见 docs/product/design-log.md):
 *   Tile          粉彩大圆角方块: 插画色叠在暖白纸上, 一块一件事, 块里放网页的插画
 *   Say / Mine    对话气泡, 和网页的问答 (apps/web/src/features/ask/components/exchange.tsx) 一样:
 *                 Folio 的话靠左 (纸色页面白气泡, 白色页面浅灰)、左上角小圆角, 前面淡紫圆底的 Folio 小头像; 你的话靠右淡紫、右下角小圆角
 *   CiteMark      回答里的 [n] 角标 (原文引用卡片在 features/practice/parts.tsx 的 SourceQuote)
 *   ResultMark    对 (薄荷绿对勾) / 再看看 (黄色箭头) 的小图块; StatePill 章节的掌握程度
 *   FileTile      文档的文件小图块 (网页 FileTileArt); Sparkle 小星星
 */

import { formatOf, formatOfFilename } from "@askfolio/core/formats";
import { colors } from "@askfolio/tokens";
import type { SectionState } from "@askfolio/core/learn";
import { Feather } from "@expo/vector-icons";
import type { ReactNode } from "react";
import { Pressable, Text, View, type ViewStyle } from "react-native";
import { Art, type ArtName, type FolioColor } from "@/art/art";
import { useT } from "@/i18n";
import { alpha, font, mix, radius, shadow, space, ui } from "@/theme";
import { OnTile, onTile } from "./on-tile";
import { T } from "./text";

/** 插画色按透明度叠在纸上 (方块的底色): 和设计稿的 bg-art-lilac/35 一样 */
export function tint(color: FolioColor, a = 0.35) {
  // 黄色当底色时一律用奶油黄 (token cream): 插画黄叠透明度会偏绿偏脏
  if (color === "butter") return colors.light.cream;
  // 混进浅色的纸里, 得到一块实色: 两种模式下同一块明亮的粉彩 (深色模式不叠在深色底上, 那样会发灰), 见 ui/on-tile.tsx
  return mix(ui.art[color], onTile.paper, a);
}

/** 每种颜色在方块里的浓淡 (黄色本身浅, 要浓一点才看得出来) */
const ALPHA: Record<FolioColor, number> = { lilac: 0.35, butter: 0.45, mint: 0.4, sky: 0.4, peach: 0.38 };

export function Tile({
  color,
  children,
  onPress,
  height,
  padding = 18,
  style,
  accessibilityLabel,
}: {
  color: FolioColor;
  children: ReactNode;
  onPress?: () => void;
  height?: number;
  padding?: number;
  style?: ViewStyle;
  accessibilityLabel?: string;
}) {
  const box: ViewStyle = { height, borderRadius: radius.xl, padding, overflow: "hidden", backgroundColor: tint(color, ALPHA[color]) };
  // 方块上的字、按钮、插画用浅色模式的颜色 (ui/on-tile.tsx)
  if (!onPress) return <View style={[box, style]}><OnTile>{children}</OnTile></View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => [box, style, { opacity: pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.985 : 1 }] }]}
    >
      <OnTile>{children}</OnTile>
    </Pressable>
  );
}

/** 方块右上角的小圆箭头: 告诉人「这块能点进去」(数字为主的方块, 比如学习页的学习报告) */
export function TileArrow() {
  return (
    <View style={{ position: "absolute", top: 13, right: 13, width: 24, height: 24, borderRadius: radius.pill, backgroundColor: alpha(onTile.card, 0.7), alignItems: "center", justifyContent: "center" }}>
      {/* 和「编辑 / 删除」小胶囊的图标一样是石墨灰; 方块两种模式都是浅色粉彩, 用浅色模式的石墨灰 (onTile) */}
      <Feather name="arrow-up-right" size={13} color={onTile.graphite} />
    </View>
  );
}

/** 方块里的标题 + 一句说明 (方块上的字用墨色, 说明是墨色 60%) */
export function TileText({ title, sub, big = false }: { title: string; sub?: string; big?: boolean }) {
  return (
    <View>
      <T variant="body" color={onTile.ink} numberOfLines={2} style={{ fontSize: big ? 26 : 17, lineHeight: big ? 31 : 22, fontFamily: big ? font.regular : font.medium, letterSpacing: big ? -0.6 : -0.2 }}>
        {title}
      </T>
      {sub ? (
        <T variant="small" color={onTile.sub} numberOfLines={2} style={{ marginTop: space[0.5], fontSize: 12.5 }}>
          {sub}
        </T>
      ) : null}
    </View>
  );
}

/** 方块里的大数字 (36% / 3) + 下面一行小字 */
/**
 * 方块里「上面一行说明 + 大数字 (+ 浅一点的单位) + 可选的一行小字」:
 *   lg  学习报告的「已掌握」, 模型页的「今天的免费回答」
 *   md  模型页的「本月用量」两块 (note: 一共多少 token)
 * TileFigure 是另一种版式 (数字在上, 说明在下), 用在首页和「我的」的小方块.
 */
export function TileStat({ label, value, unit, note, size = "lg" }: { label: string; value: string | number; unit?: string; note?: string; size?: "lg" | "md" }) {
  const lg = size === "lg";
  return (
    <View>
      <T variant="small" color={onTile.sub} style={lg ? undefined : { fontSize: 12 }}>{label}</T>
      <Text style={{ marginTop: lg ? space[1] : space[1.5], fontFamily: font.mono, fontSize: lg ? 46 : 26, lineHeight: lg ? 52 : 32, color: onTile.ink }}>
        {value}
        {unit ? <Text style={{ fontSize: lg ? 18 : 13, color: alpha(onTile.ink, 0.5) }}>{unit}</Text> : null}
      </Text>
      {note ? <T variant="small" color={alpha(onTile.ink, 0.55)} style={{ fontSize: 12 }}>{note}</T> : null}
    </View>
  );
}

export function TileFigure({ value, unit, label }: { value: string | number; unit?: string; label: string }) {
  return (
    <View>
      <Text style={{ fontSize: 28, lineHeight: 30, fontFamily: font.mono, color: onTile.ink, letterSpacing: -0.5 }}>
        {value}
        {unit ? <Text style={{ fontSize: 14, color: alpha(onTile.ink, 0.5) }}>{unit}</Text> : null}
      </Text>
      <T variant="small" color={onTile.sub} style={{ marginTop: space[1.5], fontSize: 12 }}>{label}</T>
    </View>
  );
}



/**
 * Folio 的话 (照网页回答): 头像 + 气泡, footer 放在气泡下面 (出处、操作).
 * on = 气泡放在什么底色上: 纸色页面 (提问 / 报告 / 问答历史, 默认) 用白气泡 + 一圈细边框; 白色页面 (做题) 用浅灰气泡. 气泡要和底色分得开
 * name: 气泡上面一行小字「Folio」(提问页用: 像对话里写着是谁在说)
 * 气泡大圆角 (radius.xl), 靠头像的左上角是小尖角 (radius.xs)
 */
export function Say({ children, footer, on = "paper", name }: { children: ReactNode; footer?: ReactNode; on?: "paper" | "card"; name?: string }) {
  return (
    <View style={{ flexDirection: "row", gap: space[2] }}>
      <View style={{ width: 32, height: 32, borderRadius: radius.pill, backgroundColor: tint("lilac", 0.3), alignItems: "center", justifyContent: "center" }}>
        <OnTile>
          <Art name="folioMark" width={14} />
        </OnTile>
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        {name ? <Text style={{ marginTop: space[1.5], marginBottom: space[1.5], fontSize: 12, fontFamily: font.medium, color: ui.graphite }}>{name}</Text> : null}
        <View
          style={{
            alignSelf: "flex-start",
            maxWidth: "100%",
            borderRadius: radius.xl,
            borderTopLeftRadius: radius.xs,
            backgroundColor: on === "paper" ? ui.card : ui.bubble,
            ...(on === "paper" ? { borderWidth: 1, borderColor: ui.line } : null),
            paddingHorizontal: space[4],
            paddingVertical: space[3],
          }}
        >
          {children}
        </View>
        {footer ? <View style={{ marginTop: space[2] }}>{footer}</View> : null}
      </View>
    </View>
  );
}

/** 气泡里的正文 (15px, 行高 26: 和网页回答一样) */
export function SayText({ children }: { children: ReactNode }) {
  return <Text style={{ fontSize: 15, lineHeight: 26, fontFamily: font.regular, color: ui.ink }}>{children}</Text>;
}

/** 你的话 (照网页的问题气泡) */
export function Mine({ children }: { children: ReactNode }) {
  return (
    <View style={{ alignItems: "flex-end" }}>
      <View style={{ maxWidth: "85%", borderRadius: radius.xl, borderBottomRightRadius: radius.xs, backgroundColor: ui.brandWashStrong, paddingHorizontal: space[4], paddingVertical: space[3] }}>
        <Text style={{ fontSize: 15, lineHeight: 22, fontFamily: font.regular, color: ui.ink }}>{children}</Text>
      </View>
    </View>
  );
}

/** 回答里的 [n]: 品牌色小圆标 */
export function CiteMark({ n }: { n: number }) {
  // 窄空格包住数字: 底色只盖住这一个角标; 几个角标挨着时由调用方在中间放普通空格隔开 (AnswerText)
  return <Text style={{ fontSize: 10, fontFamily: font.mono, color: ui.brand, backgroundColor: alpha(ui.brand, 0.12) }}>{`\u2009${n}\u2009`}</Text>;
}


/** 对 / 再看看 (网页 ResultMark): 薄荷绿对勾 / 黄色箭头, 不用红色 */
export function ResultMark({ right }: { right: boolean }) {
  return (
    <View style={{ width: 24, height: 24, borderRadius: radius.sm, alignItems: "center", justifyContent: "center", backgroundColor: right ? tint("mint", 0.35) : tint("butter", 0.4) }}>
      {/* 小图块是浅色的粉彩 (两种模式一样), 图标用浅色模式的绿 / 琥珀 */}
      <Feather name={right ? "check" : "rotate-cw"} size={13} color={right ? onTile.ok : onTile.warn} />
    </View>
  );
}

const STATE_FG: Record<SectionState, string> = { new: ui.graphite, learning: ui.stateText.learning, review: ui.stateText.review, familiar: ui.ok, star: ui.stateText.star };

export function StatePill({ state }: { state: SectionState }) {
  const t = useT().learn.states;
  const fg = STATE_FG[state];
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space[1], borderRadius: radius.pill, borderWidth: 1, borderColor: alpha(fg, 0.2), backgroundColor: alpha(fg, 0.07), paddingHorizontal: space[2], paddingVertical: space[0.5] }}>
      <View style={{ width: 5, height: 5, borderRadius: radius.pill, backgroundColor: fg }} />
      <Text style={{ fontSize: 11.5, fontFamily: font.medium, color: fg }}>{t[state]}</Text>
    </View>
  );
}

/** 白色小胶囊 (建议问题, 追问按钮) */
export function Chip({ label, onPress, bordered = false }: { label: string; onPress?: () => void; bordered?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        borderRadius: radius.pill,
        paddingHorizontal: space[3],
        paddingVertical: space[2],
        backgroundColor: ui.card,
        borderWidth: bordered ? 1 : 0,
        borderColor: ui.line,
        boxShadow: bordered ? undefined : shadow.hairline,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Text style={{ fontSize: 13, fontFamily: font.regular, color: ui.ink }}>{label}</Text>
    </Pressable>
  );
}

/** 文档的文件小图块: 按文件类型 (或文件名) 找格式 (共用的格式表 @askfolio/core/formats), 扩展名和颜色和网页一样 */
export function FileTile({ name = "", type, size = 44 }: { name?: string; type?: string; size?: number }) {
  const format = type ? formatOf(type) : formatOfFilename(name);
  return <Art name={`file_${format.ext}` as ArtName} width={size} />;
}

export function Sparkle({ color, size }: { color: "butter" | "sky" | "peach" | "lilac" | "mint"; size: number }) {
  return <Art name={`sparkle_${color}` as ArtName} width={size} />;
}

/** 白色的列表卡片 (文档一行, 设置一行): 白底大圆角, 一层很淡的投影 */
/**
 * 一组里选中 / 没选中: 选中 = 淡紫底 + 品牌紫边; 没选中 = 白底 + 浅灰边.
 * 两种的边一样宽, 切换时不会跳一下. 用在: 新建知识库的可见性, 做题的选项, 验证码格子, 服务商胶囊, 知识库列表, 目标小卡
 */
export function selectable(on: boolean): ViewStyle {
  return { backgroundColor: on ? ui.brandWash : ui.card, borderWidth: 1.5, borderColor: on ? ui.brand : ui.line };
}

export const listCard: ViewStyle = { backgroundColor: ui.card, borderRadius: radius.lg, boxShadow: shadow.hairline };
