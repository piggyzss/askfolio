/**
 * 设置项的白卡片: 「模型和用量」的模型参数、「偏好」页都用它, 不在页面里各写一套.
 *
 *   SettingCard  白卡片 (listCard + 四周 16 的内边距), 里面放一项或几项
 *   SettingItem  一项: 标题 (正文中等字重) + 一句说明 (小字) + 控件 (通常是撑满的 Segmented, 或几张选项卡片);
 *                不是第一项时上面一条细线隔开 (和内容一样宽); note: 控件下面再补一句 (比如哪些模型不支持)
 */

import type { ReactNode } from "react";
import { View, type ViewStyle } from "react-native";
import { font, space, typo, ui } from "@/theme";
import { listCard } from "./blocks";
import { T } from "./text";

export function SettingCard({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[{ ...listCard, padding: space[4] }, style]}>{children}</View>;
}

export function SettingItem({
  title,
  description,
  note,
  first = false,
  children,
}: {
  title: string;
  description?: ReactNode;
  note?: ReactNode;
  first?: boolean;
  children: ReactNode;
}) {
  return (
    <View>
      {!first && <View style={{ height: 1, backgroundColor: ui.line, marginVertical: space[4] }} />}
      <T variant="body" style={{ fontFamily: font.medium }}>{title}</T>
      {description ? <T variant="small" style={{ marginTop: space[0.5], ...typo[13] }}>{description}</T> : null}
      <View style={{ marginTop: space[3] }}>{children}</View>
      {note ? <T variant="small" style={{ marginTop: space[2], ...typo[12] }}>{note}</T> : null}
    </View>
  );
}
