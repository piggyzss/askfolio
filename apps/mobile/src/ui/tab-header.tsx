/**
 * 四个标签页统一的头部 (各页头部不一样会很割裂). 一条规则:
 *   左边是「我在哪」: 大标题, 下面一行是当前知识库 (library, 点了切换; 学习 / 提问 / 知识库标签放, 我的不放) 或一行灰色小字 (sub)
 *   右边是「我能做什么」: 最前面是布局放进来的东西 (ui/header-slot.tsx: 星星快用完时的小胶囊), 然后一排圆形图标按钮 (actions, 比如提问页的问答历史), 最右边固定是浅色 / 深色切换 + 扫码 (每页都有)
 * 右上角不再放知识库胶囊: 以前胶囊 + 历史 + 扫码挤在一起, 标题被挤短 (2026-11-25 改, 见 docs/product/design-log.md).
 */

import { router } from "expo-router";
import type { ReactNode } from "react";
import { View } from "react-native";
import { useT } from "@/i18n";
import { HeaderButton } from "./header-button";
import { useHeaderSlot } from "./header-slot";
import { ThemeButton } from "./theme-button";
import { T } from "./text";
import { space } from "@/theme";

export function TabHeader({ title, sub, library, actions }: { title: string; sub?: string; library?: ReactNode; actions?: ReactNode }) {
  const t = useT();
  const slot = useHeaderSlot();
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-start", gap: space[3] }}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ minHeight: 40, justifyContent: "center" }}>
          <T variant="display" numberOfLines={1}>{title}</T>
        </View>
        {library ? <View style={{ marginTop: space[1], flexDirection: "row" }}>{library}</View> : sub ? <T variant="small" numberOfLines={1} style={{ marginTop: space[1] }}>{sub}</T> : null}
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space[2], minHeight: 40 }}>
        {slot}
        {actions}
        <ThemeButton />
        <HeaderButton icon="scan" label={t.mobile.qr.entry} onPress={() => router.push("/scan")} />
      </View>
    </View>
  );
}
