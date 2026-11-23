/**
 * 文档列表的一行 (书架, 知识库详情共用):
 * 白卡片 + 文件小图块 + 名字 (中粗) + 一行小字, 右边一个槽 (处理状态 StatusDot, 或者掌握状态的胶囊).
 */

import type { DocumentStatus } from "@askfolio/core/api";
import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import { useT } from "@/i18n";
import { font, radius, ui } from "@/theme";
import { FileTile, listCard } from "./blocks";
import { T } from "./text";

const STATUS_COLOR: Record<DocumentStatus, string> = { pending: ui.warn, processing: ui.brand, ready: ui.ok, failed: ui.danger };

/** 处理状态: 一个小圆点 + 一个词 (排队中 / 处理中 / 已就绪 / 失败), 同一个颜色 */
export function StatusDot({ status }: { status: DocumentStatus }) {
  const t = useT();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
      <View style={{ width: 6, height: 6, borderRadius: radius.xs, backgroundColor: STATUS_COLOR[status] }} />
      <T variant="small" color={STATUS_COLOR[status]} style={{ fontSize: 12 }}>{t.ui.status[status]}</T>
    </View>
  );
}

export function DocRow({
  filename,
  title,
  meta,
  right,
  onPress,
  disabled,
  mono = false,
}: {
  filename: string;
  title: string;
  meta: string;
  right?: ReactNode;
  onPress?: () => void;
  disabled?: boolean;
  /** 小字用等宽字体 (文件大小这种数字) */
  mono?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled || !onPress}
      onPress={onPress}
      style={({ pressed }) => ({ ...listCard, flexDirection: "row", alignItems: "center", gap: 12, padding: 12, opacity: pressed ? 0.8 : 1 })}
    >
      <FileTile name={filename} size={42} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <T variant="body" numberOfLines={1} style={{ fontFamily: font.medium }}>{title}</T>
        <T variant="small" numberOfLines={2} style={{ marginTop: 1, fontSize: 12, fontFamily: mono ? font.mono : undefined }}>{meta}</T>
      </View>
      {right}
    </Pressable>
  );
}
