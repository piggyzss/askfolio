/**
 * 根布局: 字体, 语言, 登录状态, 安全区; 然后按登录状态决定能进哪些页面.
 *   没登录: welcome (三页介绍), login (登录), phone (手机号登录)
 *   已登录、还没同意把数据发给 AI: 只有 ai-consent (第一次用 AI 前征得同意, 见 src/features/consent/ai-consent.tsx)
 *   已登录、同意过: (tabs) 四个标签 —— 学习, 提问, 知识库, 我的; new-library (新建知识库, 从底部滑上来), kb/[id] (一个知识库: 文档 + 上传), source (看原文, 出处标亮), model (模型和用量), practice (做题, 从底部滑上来), report (学习报告)
 * Stack.Protected: guard 为 false 的那组页面进不去, 会被带到第一个能进的页面.
 *
 * 开屏: 系统的启动画面 (纯白) 一直留到字体加载完, 然后显示我们自己的开屏 (纸底 + Folio + 字标),
 * 直到确认完登录状态, 而且至少停 1.2 秒, 不会一闪而过.
 */

import { Figtree_400Regular, Figtree_500Medium, useFonts } from "@expo-google-fonts/figtree";
import { SourceCodePro_500Medium } from "@expo-google-fonts/source-code-pro";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { SessionProvider, useSession } from "@/auth/session";
import { AiConsentProvider, useAiConsent } from "@/features/consent/ai-consent";
import { Splash } from "@/features/splash/splash";
import { LocaleProvider } from "@/i18n";
import { ui } from "@/theme";

SplashScreen.preventAutoHideAsync().catch(() => {});

const MIN_SPLASH_MS = 1200;

function Routes() {
  const session = useSession();
  const consent = useAiConsent().status;
  const [minDone, setMinDone] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setMinDone(true), MIN_SPLASH_MS);
    return () => clearTimeout(timer);
  }, []);

  if (session.status === "loading" || consent === "loading" || !minDone) return <Splash />;
  const signedIn = session.status === "signedIn";
  const ready = signedIn && consent === "given";
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: ui.paper } }}>
      <Stack.Screen name="index" />
      <Stack.Protected guard={signedIn && !ready}>
        <Stack.Screen name="ai-consent" />
      </Stack.Protected>
      <Stack.Protected guard={ready}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="new-library" options={{ presentation: "modal", animation: "slide_from_bottom" }} />
        <Stack.Screen name="edit-library" options={{ presentation: "modal", animation: "slide_from_bottom" }} />
        <Stack.Screen name="kb/[id]" />
        <Stack.Screen name="doc/[id]" />
        <Stack.Screen name="source" />
        <Stack.Screen name="model" />
        <Stack.Screen name="report" />
        <Stack.Screen name="practice" options={{ presentation: "fullScreenModal", animation: "slide_from_bottom", gestureEnabled: false }} />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="welcome" />
        <Stack.Screen name="login" />
        <Stack.Screen name="phone" options={{ animation: "slide_from_bottom" }} />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({ Figtree_400Regular, Figtree_500Medium, SourceCodePro_500Medium });
  useEffect(() => {
    if (fontsLoaded) SplashScreen.hideAsync().catch(() => {});
  }, [fontsLoaded]);
  if (!fontsLoaded) return null;
  return (
    <SafeAreaProvider>
      <LocaleProvider>
        <SessionProvider>
          <StatusBar style="auto" />
          <AiConsentProvider>
            <Routes />
          </AiConsentProvider>
        </SessionProvider>
      </LocaleProvider>
    </SafeAreaProvider>
  );
}
