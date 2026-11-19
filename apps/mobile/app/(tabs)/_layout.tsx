/**
 * 登录后的四个标签: 学习, 提问, 知识库, 我的. 标签栏 (2026-11-19 定稿): 实色纸底 + 一条细线, 只有图标 (自己画的一套,
 * 见 ui/tab-icons.tsx); 当前这一个墨色 + 一处品牌紫, 其余浅灰. 文字只给读屏 (accessibilityLabel).
 */

import { Tabs } from "expo-router";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useT } from "@/i18n";
import { ui } from "@/theme";
import { TabIcon, type TabName } from "@/ui/tab-icons";

export default function TabsLayout() {
  const t = useT().mobile.tabs;
  const insets = useSafeAreaInsets();
  const labels: Record<TabName, string> = { learn: t.learn, ask: t.ask, library: t.library, me: t.me };
  return (
    <Tabs
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: ui.paper } }}
      tabBar={({ state, navigateToTab }) => (
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-around",
            paddingHorizontal: 28,
            paddingTop: 10,
            paddingBottom: Math.max(insets.bottom, 12),
            backgroundColor: ui.paper,
            borderTopWidth: 1,
            borderTopColor: ui.line,
          }}
        >
          {state.routes.map((route, i) => {
            const focused = state.index === i;
            const name = route.name as TabName;
            return (
              <Pressable
                key={route.key}
                accessibilityRole="tab"
                accessibilityLabel={labels[name]}
                accessibilityState={{ selected: focused }}
                onPress={() => !focused && navigateToTab(route.key)}
                style={{ width: 52, height: 44, alignItems: "center", justifyContent: "center" }}
              >
                <TabIcon name={name} active={focused} />
              </Pressable>
            );
          })}
        </View>
      )}
    >
      <Tabs.Screen name="learn" />
      <Tabs.Screen name="ask" />
      <Tabs.Screen name="library" />
      <Tabs.Screen name="me" />
    </Tabs>
  );
}
