/**
 * 圆形图标按钮 (返回 / 关闭 / 收起), 所有页面共用:
 *   tone="card"  白底 + 一点投影 (默认): 放在纸色页面或色块上
 *   tone="paper" 纸色底, 没有投影: 放在白色页面上 (做题页)
 * onPress 不传就是返回上一页.
 */

import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import { Pressable, type ViewStyle } from "react-native";
import { alpha, alphas, iconSize, pressedOpacity, radius, shadow, ui } from "@/theme";

export function RoundButton({
  icon,
  label,
  onPress = () => router.back(),
  tone = "card",
  style,
}: {
  icon: "chevron-left" | "chevron-down" | "x";
  label: string;
  onPress?: () => void;
  /** glass: 放在彩色底上 (加油包的品牌紫头部): 白色半透明底 + 白色图标 */
  tone?: "card" | "paper" | "glass";
  style?: ViewStyle;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [
        { width: 40, height: 40, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", opacity: pressed ? pressedOpacity : 1 },
        tone === "card" ? { backgroundColor: ui.card, boxShadow: shadow.button } : tone === "glass" ? { backgroundColor: alpha("#ffffff", alphas[20]) } : { backgroundColor: ui.paper },
        style,
      ]}
    >
      <Feather name={icon} size={iconSize[20]} color={tone === "glass" ? "#ffffff" : ui.ink} />
    </Pressable>
  );
}
