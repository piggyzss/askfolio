/**
 * 一整页的外壳 (所有页面同样的边距):
 * 纸色底, 可以滚动, 上下让开安全区 (刘海, Home 条), 左右 20; iPad 上内容居中成一栏 (theme 的 column).
 *   keyboard   页面里有输入框: 键盘弹出时把内容顶上去 (iOS)
 * 键盘怎么收 (所有页面都一样, 不用每页自己写): 点空白处收 (keyboardShouldPersistTaps="handled": 没被按钮、输入框接住的点按会收键盘),
 *   往下拖内容也收 (keyboardDismissMode). 底部抽屉里的输入见 sheet.tsx.
 *   tab        标签页: 底部不另外让安全区 (标签栏已经让过了)
 *   onRefresh  下拉刷新
 * 整页不另加进场动画: 页面进出交给系统的转场 (推入 / 从底部升起), 内容再自己动一次会和系统的动作叠在一起, 不像原生.
 */

import type { ReactNode } from "react";
import { KeyboardAvoidingView, Platform, RefreshControl, ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { column, space, ui } from "@/theme";

/** 有输入框的滚动区都铺上它 (Screen 自己用, 自己写 ScrollView 的页面也用): 点空白处、往下拖都收键盘 */
export const keyboardTaps = {
  keyboardShouldPersistTaps: "handled",
  keyboardDismissMode: Platform.OS === "ios" ? "interactive" : "on-drag",
} as const;

export function Screen({
  children,
  keyboard = false,
  tab = false,
  refreshing = false,
  onRefresh,
}: {
  children: ReactNode;
  keyboard?: boolean;
  tab?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
}) {
  const insets = useSafeAreaInsets();
  const scroll = (
    <ScrollView
      style={{ flex: 1, backgroundColor: ui.paper }}
      {...keyboardTaps}
      contentContainerStyle={{ ...column, paddingTop: insets.top + space[3], paddingHorizontal: space[5], paddingBottom: (tab ? 0 : insets.bottom) + space[10] }}
      refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={ui.brand} /> : undefined}
    >
      {children}
    </ScrollView>
  );
  if (!keyboard) return scroll;
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: ui.paper }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      {scroll}
    </KeyboardAvoidingView>
  );
}
