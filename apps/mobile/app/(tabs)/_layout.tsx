/**
 * 登录后的四个标签: 学习, 提问, 知识库, 我的. 标签栏 (设计稿定下来的): 悬浮的磨砂玻璃胶囊, 只有图标;
 * 当前这一个是品牌紫图标 + 一圈淡紫圆底. 文字只给读屏 (accessibilityLabel).
 */

import { Feather } from "@expo/vector-icons";
import { Tabs } from "expo-router";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useT } from "@/i18n";
import { ui } from "@/theme";
import { Frost } from "@/ui/frost";

const ICONS = { learn: "book-open", ask: "message-circle", library: "folder", me: "user" } as const;

export default function TabsLayout() {
  const t = useT().mobile.tabs;
  const insets = useSafeAreaInsets();
  const labels = { learn: t.learn, ask: t.ask, library: t.library, me: t.me };
  return (
    <Tabs
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: "transparent" } }}
      tabBar={({ state, navigateToTab }) => (
        <View pointerEvents="box-none" style={{ position: "absolute", left: 22, right: 22, bottom: Math.max(insets.bottom, 12) + 4 }}>
          <Frost radius={999} style={{ height: 64 }}>
            <View style={{ flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "space-around", paddingHorizontal: 8 }}>
              {state.routes.map((route, i) => {
                const focused = state.index === i;
                const name = route.name as keyof typeof ICONS;
                return (
                  <Pressable
                    key={route.key}
                    accessibilityRole="tab"
                    accessibilityLabel={labels[name]}
                    accessibilityState={{ selected: focused }}
                    onPress={() => !focused && navigateToTab(route.key)}
                    style={{ width: 50, height: 50, borderRadius: 25, alignItems: "center", justifyContent: "center", backgroundColor: focused ? ui.brandWash : "transparent" }}
                  >
                    <Feather name={ICONS[name]} size={22} color={focused ? ui.brand : "#a9a6b2"} />
                  </Pressable>
                );
              })}
            </View>
          </Frost>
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
