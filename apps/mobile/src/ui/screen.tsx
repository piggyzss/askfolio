/**
 * 一整页的外壳 (所有页面同样的边距):
 * 纸色底, 可以滚动, 上下让开安全区 (刘海, Home 条), 左右 20; iPad 上内容居中成一栏 (theme 的 column).
 *   keyboard   页面里有输入框: 键盘弹出时把内容顶上去 (iOS)
 *   tab        标签页: 底部不另外让安全区 (标签栏已经让过了)
 *   onRefresh  下拉刷新
 */

import type { ReactNode } from "react";
import { KeyboardAvoidingView, Platform, RefreshControl, ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { column, ui } from "@/theme";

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
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ ...column, paddingTop: insets.top + 12, paddingHorizontal: 20, paddingBottom: (tab ? 0 : insets.bottom) + 40 }}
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
