/**
 * 按钮一律胶囊. 默认高 48; 主要操作给 52–54, 卡片里、一行里的小按钮可以 36–44
 * (手指点的目标尽量不小于 44, 苹果的人机界面指南; 太小的用 hitSlop 补).
 *   primary  黑色 (ui.fill): 每页最多一个最重要的操作 (手机号登录, 开始使用, 保存并验证)
 *   light    白底墨字: 放在深色 / 彩色底上
 *   outline  白底细边框: 次要操作 (跳过, 完成)
 *   plain    只有字: 退出登录这类低调的操作
 */

import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { alpha, alphas, font, radius, space, typo, ui } from "@/theme";
import { onTile, useOnTile } from "./on-tile";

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
  primary: { bg: ui.fill, fg: ui.onFill, border: ui.fill },
  light: { bg: ui.onFill, fg: ui.ink, border: ui.onFill },
  outline: { bg: ui.onFill, fg: ui.ink, border: ui.line },
  plain: { bg: "transparent", fg: ui.graphite, border: "transparent" },
} as const;

// 彩色方块上 (ui/on-tile.tsx): 主按钮是墨黑胶囊 (浅色模式的样子), 两种模式一样
const ON_TILE_LOOK: Record<keyof typeof LOOK, { bg: string; fg: string; border: string }> = {
  primary: { bg: onTile.fill, fg: onTile.onFill, border: onTile.fill },
  light: { bg: onTile.card, fg: onTile.ink, border: onTile.card },
  outline: { bg: onTile.card, fg: onTile.ink, border: alpha(onTile.ink, alphas[12]) },
  plain: { bg: "transparent", fg: onTile.graphite, border: "transparent" },
};

export function Button({ label, onPress, variant = "primary", icon, leading, busy, disabled, height = 48, accessibilityLabel, flex, color }: Props) {
  const look = (useOnTile() ? ON_TILE_LOOK : LOOK)[variant];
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
        borderRadius: radius.pill,
        paddingHorizontal: label ? (leading ? space[4] : space[5]) : 0,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: space[2],
        backgroundColor: look.bg,
        // 只有 outline 有边框: 别的边框和底色同色, 压在图片 / 彩色底上时边缘会多出一圈细线
        borderWidth: variant === "outline" ? 1 : 0,
        borderColor: look.border,
        outlineStyle: "solid", // 网页预览里按钮被聚焦时不画聚焦框 (浏览器默认的 auto 框宽度设 0 也照样画)
        outlineWidth: 0,
        opacity: off ? 0.45 : pressed ? 0.8 : 1,
        transform: [{ scale: pressed ? 0.98 : 1 }],
      })}
    >
      {busy ? <ActivityIndicator color={fg} /> : null}
      {!busy && leading ? <View>{leading}</View> : null}
      {/* 一行放不下时缩成省略号, 不折成两行顶出胶囊 (两个按钮并排时最容易出现) */}
      {!busy && label ? <Text numberOfLines={1} style={{ flexShrink: 1, ...typo[15], fontFamily: font.medium, color: fg }}>{label}</Text> : null}
      {!busy && icon ? <View>{icon}</View> : null}
    </Pressable>
  );
}
