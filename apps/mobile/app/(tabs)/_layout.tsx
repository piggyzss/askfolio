/**
 * 登录后的四个标签: 学习, 提问, 知识库, 我的. 标签栏: 白底 + 一条细线, 图标 (自己画的一套,
 * 见 ui/tab-icons.tsx) 下面一行小字; 当前这一个墨色 + 一处品牌紫, 其余浅灰.
 * 切标签: 不做动画, 点了立刻换 (和 iOS 系统 App 一样).
 */

import { Tabs } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useT } from "@/i18n";
import { border, column, font, space, typo, ui } from "@/theme";
import { TabIcon, type TabName } from "@/ui/tab-icons";
import { StarsIntro } from "@/features/stars/intro";
import { StarsTopChip } from "@/features/stars/top-chip";
import { HeaderSlotProvider } from "@/ui/header-slot";
import { startPurchases } from "@/features/stars/iap";
import { useFeatures } from "@/features/app-config/app-config";
import { useEffect } from "react";

export default function TabsLayout() {
  const t = useT().mobile.tabs;
  const insets = useSafeAreaInsets();
  // 开着星星: 登录后连上 App Store, 听加油包的交易 (上次没处理完的会在这时重放, 补上星星)
  const starsOn = useFeatures().stars;
  useEffect(() => {
    if (starsOn) void startPurchases();
  }, [starsOn]);
  const labels: Record<TabName, string> = { learn: t.learn, ask: t.ask, library: t.library, me: t.me };
  return (
    // 星星快用完时的小胶囊: 放进每个标签页头部右边的位置 (ui/header-slot.tsx)
    <HeaderSlotProvider value={<StarsTopChip />}>
    <Tabs
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: ui.paper }, animation: "none" }}
      tabBar={({ state, navigateToTab }) => (
        <View
          style={{
            paddingHorizontal: space[5],
            paddingTop: space[2],
            paddingBottom: Math.max(insets.bottom, space[2]),
            backgroundColor: ui.card,
            borderTopWidth: border.hair,
            borderTopColor: ui.line,
          }}
        >
          {/* 四个标签排在一栏宽里 (iPad 上不散到整个屏幕两头) */}
          <View style={{ ...column, flexDirection: "row", justifyContent: "space-around" }}>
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
                  style={{ width: 64, height: 50, alignItems: "center", justifyContent: "center", gap: space[0.5] }}
                >
                  <TabIcon name={name} active={focused} size={28} fill={ui.card} />
                  <Text style={{ ...typo[11], fontFamily: focused ? font.medium : font.regular, color: focused ? ui.ink : ui.soft }}>{labels[name]}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}
    >
      <Tabs.Screen name="learn" />
      <Tabs.Screen name="ask" />
      <Tabs.Screen name="library" />
      <Tabs.Screen name="me" />
    </Tabs>
    {/* 开着星星、这台手机还没看过: 介绍一次 */}
    <StarsIntro />
    </HeaderSlotProvider>
  );
}
