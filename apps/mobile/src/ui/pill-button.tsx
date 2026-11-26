/**
 * 小胶囊按钮: 白底 + 细边框 + 小线条图标 + 一个短词 (知识库标签卡片下面的「编辑」「删除」).
 * 比主按钮轻得多: 放在一行小字旁边做次要操作, 不抢卡片的戏. 高 30, 点按区域往外再扩 6 (hitSlop).
 */

import { Feather } from "@expo/vector-icons";
import { Pressable, Text } from "react-native";
import { border, font, iconSize, pressedOpacity, radius, space, typo, ui } from "@/theme";

export function PillButton({ icon, label, onPress }: { icon: React.ComponentProps<typeof Feather>["name"]; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      onPress={onPress}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: space[1], height: 30, paddingHorizontal: space[3], borderRadius: radius.pill, backgroundColor: ui.card, borderWidth: border.hair, borderColor: ui.line, opacity: pressed ? pressedOpacity : 1 })}
    >
      <Feather name={icon} size={iconSize[14]} color={ui.graphite} />
      <Text style={{ ...typo[13], fontFamily: font.medium, color: ui.graphite }}>{label}</Text>
    </Pressable>
  );
}
