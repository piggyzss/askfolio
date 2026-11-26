/**
 * 标签页头部右边的图标按钮 (ui/tab-header.tsx): 扫码、问答历史.
 * 只有图标, 不垫白底圆 (试过白底圆 + 细边, 作者觉得不好看, 2026-11-25).
 * 图标和底部标签栏同一套画法 (ui/tab-icons.tsx 的 HeaderIcon: 粗线条 2.2 + 圆头, 一处品牌紫).
 * 点按区域 40 × 40, 再往外 6 (hitSlop), 不小于 44.
 */

import { Pressable } from "react-native";
import { HeaderIcon, type HeaderIconName } from "./tab-icons";
import { pressedOpacity } from "@/theme";

export function HeaderButton({ icon, label, onPress }: { icon: HeaderIconName; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      onPress={onPress}
      style={({ pressed }) => ({ width: 40, height: 40, alignItems: "center", justifyContent: "center", opacity: pressed ? pressedOpacity : 1 })}
    >
      <HeaderIcon name={icon} size={28} />
    </Pressable>
  );
}
