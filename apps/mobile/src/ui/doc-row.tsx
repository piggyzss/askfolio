/**
 * 文档列表的一行 (知识库标签, 知识库详情共用):
 * 白卡片 + 文件小图块 + 名字 (中粗) + 一行小字, 右边一个槽 (上传和索引的状态胶囊 StatusPill).
 * 知识库这边只关心文件: 传上去了没有、能不能用了; 学得怎么样 (在学 / 熟悉 / 已掌握) 是学习页的事, 不在这里显示.
 */

import type { DocumentStatus } from "@askfolio/core/api";
import type { ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { useT } from "@/i18n";
import { alpha, alphas, border, font, pressedOpacity, radius, space, typo, ui } from "@/theme";
import { FileTile, listCard } from "./blocks";
import { T } from "./text";

const STATUS_COLOR: Record<DocumentStatus, string> = { pending: ui.warn, processing: ui.brand, ready: ui.ok, failed: ui.danger };

/** 上传和索引的状态: 小胶囊 (排队中 / 处理中 / 已就绪 / 失败), 样子和学习状态的胶囊 (blocks.tsx 的 StatePill) 一样 */
export function StatusPill({ status }: { status: DocumentStatus }) {
  const t = useT();
  const fg = STATUS_COLOR[status];
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space[1], borderRadius: radius.pill, borderWidth: border.hair, borderColor: alpha(fg, alphas[20]), backgroundColor: alpha(fg, alphas[8]), paddingHorizontal: space[2], paddingVertical: space[0.5] }}>
      <View style={{ width: 5, height: 5, borderRadius: radius.pill, backgroundColor: fg }} />
      <Text style={{ ...typo[12], fontFamily: font.medium, color: fg }}>{t.ui.status[status]}</Text>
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
      style={({ pressed }) => ({ ...listCard, flexDirection: "row", alignItems: "center", gap: space[3], paddingVertical: space[2], paddingHorizontal: space[3], opacity: pressed ? pressedOpacity : 1 })}
    >
      {/* 图标 34、上下留 9: 一行约 54 高 (以前 42 + 12, 约 66; 作者要稍小一点) */}
      <FileTile name={filename} size={34} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <T variant="body" numberOfLines={1} style={{ fontFamily: font.medium }}>{title}</T>
        <T variant="small" numberOfLines={2} style={{ marginTop: space[0.5], ...typo[12], fontFamily: mono ? font.mono : undefined }}>{meta}</T>
      </View>
      {right}
    </Pressable>
  );
}
