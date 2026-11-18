/**
 * 按钮一律胶囊. 黑色 (primary) 只给最重要的那一个 (开始练习, 手机号登录); 其余用 soft (淡紫底品牌紫字)
 * 或 glass (半透明白). 高度 ≥ 44: 手指点的目标不小于 44 (苹果的人机界面指南).
 */

import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { font, shadow, ui } from "@/theme";

type Props = {
  label?: string;
  onPress: () => void;
  variant?: "primary" | "soft" | "glass";
  icon?: ReactNode;
  busy?: boolean;
  disabled?: boolean;
  height?: number;
  accessibilityLabel?: string;
  /** 占满一行里剩下的宽度 */
  flex?: boolean;
};

const LOOK = {
  primary: { bg: ui.ink, fg: "#ffffff", border: "transparent", shadow: shadow.button },
  soft: { bg: ui.brandWash, fg: ui.brand, border: "transparent", shadow: undefined },
  glass: { bg: "rgba(255,255,255,0.6)", fg: ui.text, border: "rgba(255,255,255,0.8)", shadow: undefined },
} as const;

export function Button({ label, onPress, variant = "primary", icon, busy, disabled, height = 50, accessibilityLabel, flex }: Props) {
  const look = LOOK[variant];
  const off = disabled || busy;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: off, busy }}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => ({
        flex: flex ? 1 : undefined,
        height,
        minWidth: height,
        borderRadius: 999,
        paddingHorizontal: label ? 18 : 0,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        backgroundColor: look.bg,
        borderWidth: variant === "glass" ? 1 : 0,
        borderColor: look.border,
        boxShadow: look.shadow,
        opacity: off ? 0.5 : pressed ? 0.85 : 1,
        transform: [{ scale: pressed ? 0.98 : 1 }],
      })}
    >
      {busy ? <ActivityIndicator color={look.fg} /> : null}
      {!busy && label ? <Text style={{ fontSize: 15, fontFamily: font.regular, color: look.fg }}>{label}</Text> : null}
      {!busy && icon ? <View>{icon}</View> : null}
    </Pressable>
  );
}
