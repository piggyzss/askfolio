/**
 * 根布局: 字体, 语言, 登录状态, 安全区; 然后按登录状态决定能进哪些页面.
 *   没登录: welcome (三页介绍), login (登录), phone (手机号登录)
 *   已登录、还没同意把数据发给 AI: 只有 ai-consent (第一次用 AI 前征得同意, 见 src/features/consent/ai-consent.tsx)
 *   已登录、同意过: (tabs) 四个标签 —— 学习, 提问, 知识库, 我的; new-library (新建知识库, 从底部滑上来), document/[id] (文档详情, 从出处点进来时把引用那段标亮), model (模型和用量), practice (做题, 从底部滑上来), report (学习报告)
 * Stack.Protected: guard 为 false 的那组页面进不去, 会被带到第一个能进的页面.
 *
 * 开屏: 系统的启动画面 (纯白) 一直留到字体加载完, 然后显示我们自己的开屏 (纸底 + Folio + 字标),
 * 直到确认完登录状态, 而且至少停 1.8 秒, 不会一闪而过 (1.2 秒作者觉得稍短, 2026-11-25). 开屏盖在页面上面 (Fader), 页面先在下面准备好,
 * 开屏再淡出, 不是一帧之内直接换掉.
 * 拍照上传 photos (盖满整屏, 不能下拉关掉: 免得认好的字一滑就没了).
 * 版本太旧 (后端 GET /app/config 的最低版本比这个 App 新): 整屏「请更新」盖住所有页面 (src/features/app-config).
 * 从别的 App 进来的文件 (分享 / 用其他应用打开, src/features/share/incoming.ts): ShareBridge 收下, 能进 App 了 (登录、同意过) 就跳上传页 share.
 * 转场 (src/ui/motion.tsx 的 transition): 往里走一层是 push; 换「场景」(介绍, 登录, 同意, 标签页 ——
 * 登录状态一变整组换掉) 是 fade; 新建 / 编辑知识库是 sheet; 做题和扫码是 cover.
 */

import { Figtree_400Regular, Figtree_500Medium, useFonts } from "@expo-google-fonts/figtree";
import { SourceCodePro_500Medium } from "@expo-google-fonts/source-code-pro";
import { router, Stack, usePathname } from "expo-router";
import { ShareIntentModule, ShareIntentProvider, useShareIntentContext } from "expo-share-intent";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { SessionProvider, useSession } from "@/auth/session";
import { setCrashUser, withCrashReporting } from "@/crash";
import { useAppConfigRefresh, useUpdateRequired } from "@/features/app-config/app-config";
import { UpdateRequired } from "@/features/app-config/update-required";
import { AiConsentProvider, useAiConsent } from "@/features/consent/ai-consent";
import { LearnerProfileBridge } from "@/features/about-you/bridge";
import { setIncoming, useIncoming } from "@/features/share/incoming";
import { Splash } from "@/features/splash/splash";
import { LocaleProvider } from "@/i18n";
import { ui } from "@/theme";
import { Fader, transition } from "@/ui/motion";

SplashScreen.preventAutoHideAsync().catch(() => {});

const MIN_SPLASH_MS = 1800;

function Routes() {
  const session = useSession();
  const consent = useAiConsent().status;
  useAppConfigRefresh();
  const updateRequired = useUpdateRequired();
  const userId = session.status === "signedIn" ? session.user.id : null;
  useEffect(() => setCrashUser(userId), [userId]);
  const [minDone, setMinDone] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setMinDone(true), MIN_SPLASH_MS);
    return () => clearTimeout(timer);
  }, []);

  const booting = session.status === "loading" || consent === "loading";
  const signedIn = session.status === "signedIn";
  const ready = signedIn && consent === "given";
  return (
    <View style={{ flex: 1, backgroundColor: ui.paper }}>
      {!booting && (updateRequired ? <UpdateRequired /> : <Pages signedIn={signedIn} ready={ready} />)}
      {!booting && <ShareBridge ready={ready} />}
      {!booting && <LearnerProfileBridge userId={ready ? userId : null} />}
      <Fader visible={booting || !minDone}>
        <Splash />
      </Fader>
    </View>
  );
}

/**
 * 分享面板进来的文件 (expo-share-intent 收到的) 记成「待上传」; 有待上传的文件、又能进 App 了, 就跳上传页.
 * 没登录时文件留着, 登录 (和同意 AI) 之后才跳.
 */
function ShareBridge({ ready }: { ready: boolean }) {
  const { hasShareIntent, shareIntent } = useShareIntentContext();
  const incoming = useIncoming();
  const path = usePathname();
  useEffect(() => {
    const f = hasShareIntent ? shareIntent.files?.[0] : undefined;
    if (f) setIncoming({ uri: f.path, name: f.fileName, mimeType: f.mimeType, size: f.size });
  }, [hasShareIntent, shareIntent]);
  useEffect(() => {
    if (ready && incoming && path !== "/share") router.push("/share");
  }, [ready, incoming, path]);
  return null;
}

function Pages({ signedIn, ready }: { signedIn: boolean; ready: boolean }) {
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: ui.paper }, ...transition.push }}>
      <Stack.Screen name="index" options={transition.fade} />
      <Stack.Protected guard={signedIn && !ready}>
        <Stack.Screen name="ai-consent" options={transition.fade} />
      </Stack.Protected>
      <Stack.Protected guard={ready}>
        <Stack.Screen name="(tabs)" options={transition.fade} />
        <Stack.Screen name="new-library" options={transition.overlay} />
        <Stack.Screen name="edit-library" options={transition.overlay} />
        <Stack.Screen name="learn-doc/[id]" />
        <Stack.Screen name="document/[id]" />
        <Stack.Screen name="model" />
        {/* 加油包 (星星, features.stars): 从底下盖上来 */}
        <Stack.Screen name="packs" options={transition.cover} />
        <Stack.Screen name="preferences" />
        <Stack.Screen name="about-you" options={transition.cover} />
        <Stack.Screen name="memory" />
        <Stack.Screen name="report" />
        <Stack.Screen name="more" />
        <Stack.Screen name="graph/index" />
        <Stack.Screen name="graph/[area]" />
        {/* 全屏地图: 盖满全屏, 关掉侧滑返回 (单指拖动是在拖图) */}
        <Stack.Screen name="graph/map" options={{ ...transition.cover, gestureEnabled: false }} />
        <Stack.Screen name="graph/cluster" />
        <Stack.Screen name="share" options={transition.sheet} />
        {/* 公共知识库目录 (切换抽屉里「浏览公共知识库」) */}
        <Stack.Screen name="public-libraries" />
        <Stack.Screen name="photos" options={{ ...transition.cover, gestureEnabled: false }} />
        <Stack.Screen name="practice" options={{ ...transition.cover, gestureEnabled: false }} />
        {/* 复习 (间隔重复): 和做题一样从底下盖上来 */}
        <Stack.Screen name="review" options={{ ...transition.cover, gestureEnabled: false }} />
        {/* 扫码登录网页: 扫码页 + 确认页 (用 iPhone 相机扫 askfolio://qr/<id> 也直接打开确认页) */}
        <Stack.Screen name="scan" options={transition.cover} />
        <Stack.Screen name="qr/[id]" options={transition.cover} />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="welcome" options={transition.fade} />
        <Stack.Screen name="login" options={transition.fade} />
        <Stack.Screen name="phone" options={transition.rise} />
      </Stack.Protected>
    </Stack>
  );
}

function RootLayout() {
  const [fontsLoaded] = useFonts({ Figtree_400Regular, Figtree_500Medium, SourceCodePro_500Medium });
  useEffect(() => {
    if (fontsLoaded) SplashScreen.hideAsync().catch(() => {});
  }, [fontsLoaded]);
  if (!fontsLoaded) return null;
  return (
    // 分享面板 (expo-share-intent) 要包在最外面; Expo Go 里没有这个原生模块, 关掉. App 切到后台不清空 (Apple 登录弹窗也算切后台)
    <ShareIntentProvider options={{ disabled: !ShareIntentModule, resetOnBackground: false }}>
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
    </ShareIntentProvider>
  );
}

// 崩溃上报 (src/crash.ts): 正式包里包一层, 渲染时崩了也能报上去
export default withCrashReporting(RootLayout);
