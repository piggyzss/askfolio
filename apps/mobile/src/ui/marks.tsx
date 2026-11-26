/**
 * 几样小图形, 好几个页面都用 (方块、气泡这些大零件在 blocks.tsx):
 *   ART_COLORS     知识库 / 文档轮着用的插画色
 *   DocIcon        折角的彩色小文档 (和 Folio 同一个造型), 代表一份文档 (知识库胶囊里的小图标)
 *   Segments       分段进度条: 每节一段, 颜色是这一节的掌握度
 *   DefaultAvatar  没上传照片时的头像
 */

import type { SectionState } from "@askfolio/core/learn";
import { View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import type { FolioColor } from "@/art/art";
import { radius, space, ui } from "@/theme";
import { onTile, useOnTile } from "./on-tile";

export const ART_COLORS: FolioColor[] = ["lilac", "sky", "mint", "peach", "butter"];

const DOC = "M6 1.5h19l13.5 13.5V42a4.5 4.5 0 0 1-4.5 4.5H6A4.5 4.5 0 0 1 1.5 42V6A4.5 4.5 0 0 1 6 1.5z";
const FOLD = "M25 1.5V11a4 4 0 0 0 4 4h9.5";

export function DocIcon({ color, width = 36, lines = true, outline }: { color: string; width?: number; lines?: boolean; outline?: string }) {
  return (
    <Svg width={width} height={(width * 48) / 40} viewBox="0 0 40 48">
      <Path d={DOC} fill={color} stroke={outline} strokeWidth={outline ? 3 : 0} />
      <Path d={FOLD} fill={ui.onFill} fillOpacity={0.45} />
      {lines && <Path d="M9 26h16M9 32h10" stroke={ui.onFill} strokeWidth={2.6} strokeLinecap="round" opacity={0.85} />}
    </Svg>
  );
}

export function Segments({ states, height = 6 }: { states: SectionState[]; height?: number }) {
  // 在彩色方块上: 「没开始」用浅色模式的浅灰 (其余几档两种模式本来就一样)
  const onTileBg = useOnTile();
  return (
    <View style={{ flexDirection: "row", gap: space[0.5] }}>
      {states.map((s, i) => (
        <View key={i} style={{ flex: 1, height, borderRadius: radius.pill, backgroundColor: s === "new" && onTileBg ? onTile.progressNew : ui.state[s] }} />
      ))}
    </View>
  );
}

/** 没上传照片时的头像: 浅灰圆底 + 浅紫色的 Folio (折角文档, 表情用浅一点的紫, 不用黑), 和网页同一个 */
export function DefaultAvatar({ size }: { size: number }) {
  const c = ui.avatar;
  return (
    <View style={{ width: size, height: size, borderRadius: radius.pill, backgroundColor: c.bg, alignItems: "center", justifyContent: "center" }}>
      <Svg width={size * 0.46} height={size * 0.552} viewBox="0 0 40 48">
        <Path d={DOC} fill={c.paper} />
        <Path d={FOLD} fill={c.fold} />
        <Circle cx={14.5} cy={27} r={2} fill={c.face} />
        <Circle cx={24.5} cy={27} r={2} fill={c.face} />
        <Path d="M15 32.6c2.7 2.3 6.3 2.3 9 0" fill="none" stroke={c.face} strokeWidth={2.2} strokeLinecap="round" />
      </Svg>
    </View>
  );
}
