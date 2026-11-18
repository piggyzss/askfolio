/**
 * 根布局: 字体, 语言, 登录状态, 安全区; 然后按登录状态决定能进哪些页面.
 *   没登录: welcome (欢迎 / 登录), phone (手机号登录)
 *   已登录: (tabs) 四个标签 —— 学习, 提问, 知识库, 我的
 * Stack.Protected: guard 为 false 的那组页面进不去, 会被带到第一个能进的页面.
 *
 * 开屏: 系统的启动画面 (纯白) 一直留到字体加载完, 然后显示我们自己的开屏 (光晕 + Folio),
 * 直到确认完登录状态, 而且至少停 1.2 秒, 不会一闪而过.
 */

import { Inter_300Light, Inter_400Regular, Inter_500Medium, useFonts } from "@expo-google-fonts/inter";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { SessionProvider, useSession } from "@/auth/session";
import { Splash } from "@/features/splash/splash";
import { LocaleProvider } from "@/i18n";

SplashScreen.preventAutoHideAsync().catch(() => {});

const MIN_SPLASH_MS = 1200;

function Routes() {
  const session = useSession();
  const [minDone, setMinDone] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setMinDone(true), MIN_SPLASH_MS);
    return () => clearTimeout(timer);
  }, []);

  if (session.status === "loading" || !minDone) return <Splash />;
  const signedIn = session.status === "signedIn";
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: "#f5f4f7" } }}>
      <Stack.Screen name="index" />
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="(tabs)" />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="welcome" />
        <Stack.Screen name="phone" options={{ animation: "slide_from_bottom" }} />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({ Inter_300Light, Inter_400Regular, Inter_500Medium });
  useEffect(() => {
    if (fontsLoaded) SplashScreen.hideAsync().catch(() => {});
  }, [fontsLoaded]);
  if (!fontsLoaded) return null;
  return (
    <SafeAreaProvider>
      <LocaleProvider>
        <SessionProvider>
          <StatusBar style="dark" />
          <Routes />
        </SessionProvider>
      </LocaleProvider>
    </SafeAreaProvider>
  );
}
