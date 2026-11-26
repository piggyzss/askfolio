/**
 * 卡片里两行之间的细线 (一行自己带左右内边距、整行可点时用; 卡片自己带内边距的, 用 borderTop 也一样).
 * 规则: 线的左右两头都和内容对齐 (inset = 这一行的左右内边距), 不从文字处才开始 (左边会缺一块, 作者指出过),
 * 也不贯穿到卡片边上. 放在一行的最上面 (第一行不放).
 */

import { View } from "react-native";
import { ui } from "@/theme";

export function Divider({ inset }: { inset: number }) {
  return <View pointerEvents="none" style={{ position: "absolute", top: 0, left: inset, right: inset, height: 1, backgroundColor: ui.line }} />;
}
