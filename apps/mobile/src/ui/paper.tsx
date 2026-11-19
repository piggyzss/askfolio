/**
 * 「学习笔记本」的几样基本零件, 每个标签页都用:
 *   PageHeader   页面头部: 等宽小字一行 → 模块名大标题 → 灰色副标题, 右上角斜着探出一个 Folio (每页只出现这一次)
 *   IndexCard    白底细边框的卡片. 传 tab: 变成索引卡 (左上角直角, 伸出一个没有字的淡色小标签), 只给代表
 *                「一份文档 / 一个知识库」的卡片用, 标签颜色就是它的颜色; 普通区块不加 (2026-11-19: 每块都加太多了)
 *   DocIcon      折角的彩色小文档 (和 Folio 同一个造型), 代表一份文档
 *   Segments     分段进度条: 每节一段, 颜色是这一节的掌握度
 *   ProgressRing 黑色进度环, 中间写「7/12」
 *   Cite         回答里的出处角标
 */

import type { SectionState } from "@askfolio/core/learn";
import type { ReactNode } from "react";
import { Text, View, type ViewStyle } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { Art, type FolioColor, folio } from "@/art/art";
import { colors } from "@askfolio/tokens";
import { font, ui } from "@/theme";
import { T } from "./text";

export const ART_COLORS: FolioColor[] = ["lilac", "sky", "mint", "peach", "butter"];

export function PageHeader({
  eyebrow,
  title,
  greet,
  folioColor,
  above,
}: {
  eyebrow?: string;
  title: string;
  greet?: string;
  /** 右上角探出来的 Folio 的颜色; 不传就不放 (Me 页: 头像就在下面) */
  folioColor?: FolioColor;
  /** 标题上面的一行, 代替等宽小字 (Ask 的知识库切换) */
  above?: ReactNode;
}) {
  return (
    <View style={{ paddingTop: 10, paddingRight: folioColor ? 70 : 0 }}>
      {above ?? (eyebrow ? <T variant="eyebrow">{eyebrow}</T> : null)}
      <T variant="display" style={{ marginTop: 14 }}>{title}</T>
      {greet ? <T variant="greet" style={{ marginTop: 8 }}>{greet}</T> : null}
      {folioColor && (
        <View pointerEvents="none" style={{ position: "absolute", right: -4, top: -2, transform: [{ rotate: "9deg" }] }}>
          <Art name={folio(folioColor, "happy")} width={66} />
        </View>
      )}
    </View>
  );
}

export function IndexCard({ tab, children, style, padding = 16 }: { tab?: string; children: ReactNode; style?: ViewStyle; padding?: number }) {
  return (
    <View style={[{ marginTop: tab ? 13 : 0 }, style]}>
      {tab && <View
        style={{
          position: "absolute",
          left: 0,
          top: -13,
          width: 58,
          height: 14,
          borderTopLeftRadius: 8,
          borderTopRightRadius: 8,
          borderWidth: 1,
          borderBottomWidth: 0,
          borderColor: ui.line,
          backgroundColor: tab,
        }}
      />}
      <View
        style={{
          backgroundColor: ui.card,
          borderWidth: 1,
          borderColor: ui.line,
          borderRadius: 12,
          borderTopLeftRadius: tab ? 0 : 12,
          padding,
        }}
      >
        {children}
      </View>
    </View>
  );
}

const DOC = "M6 1.5h19l13.5 13.5V42a4.5 4.5 0 0 1-4.5 4.5H6A4.5 4.5 0 0 1 1.5 42V6A4.5 4.5 0 0 1 6 1.5z";
const FOLD = "M25 1.5V11a4 4 0 0 0 4 4h9.5";

export function DocIcon({ color, width = 36, lines = true, outline }: { color: string; width?: number; lines?: boolean; outline?: string }) {
  return (
    <Svg width={width} height={(width * 48) / 40} viewBox="0 0 40 48">
      <Path d={DOC} fill={color} stroke={outline} strokeWidth={outline ? 3 : 0} />
      <Path d={FOLD} fill="#ffffff" fillOpacity={0.45} />
      {lines && <Path d="M9 26h16M9 32h10" stroke="#ffffff" strokeWidth={2.6} strokeLinecap="round" opacity={0.85} />}
    </Svg>
  );
}

export function Segments({ states, height = 6 }: { states: SectionState[]; height?: number }) {
  return (
    <View style={{ flexDirection: "row", gap: 3 }}>
      {states.map((s, i) => (
        <View key={i} style={{ flex: 1, height, borderRadius: height / 2, backgroundColor: ui.state[s] }} />
      ))}
    </View>
  );
}

export function ProgressRing({ value, total, size = 36 }: { value: number; total: number; size?: number }) {
  const r = 19, c = 2 * Math.PI * r;
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Svg width={size} height={size} viewBox="0 0 44 44" style={{ position: "absolute" }}>
        <Circle cx={22} cy={22} r={r} fill="none" stroke="#efede8" strokeWidth={3.5} />
        {value > 0 && (
          <Circle
            cx={22}
            cy={22}
            r={r}
            fill="none"
            stroke={ui.ink}
            strokeWidth={3.5}
            strokeLinecap="round"
            strokeDasharray={`${(c * value) / Math.max(total, 1)} ${c}`}
            transform="rotate(-90 22 22)"
          />
        )}
      </Svg>
      <Text style={{ fontSize: 10, fontFamily: font.medium, color: ui.ink, letterSpacing: -0.2 }}>
        {value}/{total}
      </Text>
    </View>
  );
}

export function Cite({ n }: { n: number }) {
  return (
    <Text style={{ fontSize: 10.5, fontFamily: font.mono, color: ui.cite.fg, backgroundColor: ui.cite.bg }}>
      {` ${n} `}
    </Text>
  );
}

/** 没上传照片时的头像: 浅灰圆底 + 浅紫色的 Folio (折角文档, 表情用浅一点的紫, 不用黑), 和网页同一个 */
export function DefaultAvatar({ size }: { size: number }) {
  const c = colors.light;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: c.avatarBg, alignItems: "center", justifyContent: "center" }}>
      <Svg width={size * 0.46} height={size * 0.552} viewBox="0 0 40 48">
        <Path d={DOC} fill={c.avatarPaper} />
        <Path d={FOLD} fill={c.avatarFold} />
        <Circle cx={14.5} cy={27} r={2} fill={c.avatarFace} />
        <Circle cx={24.5} cy={27} r={2} fill={c.avatarFace} />
        <Path d="M15 32.6c2.7 2.3 6.3 2.3 9 0" fill="none" stroke={c.avatarFace} strokeWidth={2.2} strokeLinecap="round" />
      </Svg>
    </View>
  );
}
