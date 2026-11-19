/**
 * 按钮一律胶囊. 高度 ≥ 44: 手指点的目标不小于 44 (苹果的人机界面指南).
 *   primary  黑色: 每页最多一个 (欢迎页的手机号登录, Me 的上传照片)
 *   light    白底墨字: 放在紫色题卡上的「Continue」
 *   outline  白底细边框: 次要操作, 第三方登录
 *   plain    只有字: 退出登录这类低调的操作
 */

import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { font, ui } from "@/theme";

type Props = {
  label?: string;
  onPress: () => void;
  variant?: "primary" | "light" | "outline" | "plain";
  /** 文字后面的图标 (往右的箭头) */
  icon?: ReactNode;
  /** 文字前面的图标 (加号, 上传) */
  leading?: ReactNode;
  busy?: boolean;
  disabled?: boolean;
  height?: number;
  accessibilityLabel?: string;
  /** 占满一行里剩下的宽度 */
  flex?: boolean;
  /** 字色 (plain 时用: 比如退出登录是灰色) */
  color?: string;
};

const LOOK = {
  primary: { bg: ui.ink, fg: "#ffffff", border: ui.ink },
  light: { bg: "#ffffff", fg: ui.ink, border: "#ffffff" },
  outline: { bg: "#ffffff", fg: ui.ink, border: ui.line },
  plain: { bg: "transparent", fg: ui.graphite, border: "transparent" },
} as const;

export function Button({ label, onPress, variant = "primary", icon, leading, busy, disabled, height = 48, accessibilityLabel, flex, color }: Props) {
  const look = LOOK[variant];
  const fg = color ?? look.fg;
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
        paddingHorizontal: label ? (leading ? 18 : 20) : 0,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        backgroundColor: look.bg,
        borderWidth: 1,
        borderColor: look.border,
        opacity: off ? 0.45 : pressed ? 0.8 : 1,
        transform: [{ scale: pressed ? 0.98 : 1 }],
      })}
    >
      {busy ? <ActivityIndicator color={fg} /> : null}
      {!busy && leading ? <View>{leading}</View> : null}
      {!busy && label ? <Text style={{ fontSize: 15, fontFamily: font.medium, color: fg }}>{label}</Text> : null}
      {!busy && icon ? <View>{icon}</View> : null}
    </Pressable>
  );
}
