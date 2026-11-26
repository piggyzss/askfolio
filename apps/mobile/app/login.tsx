/**
 * 登录 (介绍和登录分开, 理由见 docs/product/design-log.md):
 *   上半屏淡紫 + 一只大 Folio (intro-art.tsx 的 LoginArt), 下面字标 + 一句话;
 *   底部按系统地区分两种 (2026-11-24, 方案 L2):
 *     中国大陆   黑色「手机号登录」+ 一排第三方登录的圆钮 (Apple 只在 iPhone 上)
 *     其他地区   黑色「通过 Apple 登录」(安卓上没有 Apple, 换成 Google) + 白色「通过 Google 登录」
 *               + 最下面一行灰色小字「GitHub · 中国大陆手机号」: 阿里云短信只能发 +86, 海外用户别被它挡在前面
 *   判断的是系统设置里的「地区」, 不是语言: 用英文系统的中国用户还是手机号在前.
 *   最下面一行隐私说明.
 * 从介绍页的「跳过」/「开始使用」进来; 来过这一页就记在本机, 以后 (比如退出登录后) 直接到这里, 不再放介绍 (app/index.tsx).
 */

import { Feather, FontAwesome } from "@expo/vector-icons";
import { getLocales } from "expo-localization";
import { router } from "expo-router";
import { type ReactNode, useEffect, useState } from "react";
import { Platform, Pressable, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { appleSignInAvailable, signInWithApple } from "@/auth/apple";
import { errorText } from "@/api/error-text";
import { SignInCancelled, signInWithProvider } from "@/auth/oauth";
import { saveSetting } from "@/auth/storage";
import { LoginArt } from "@/features/welcome/intro-art";
import { INTRO_SEEN_KEY } from "@/features/welcome/seen";
import { useT } from "@/i18n";
import { alpha, alphas, border, column, COLUMN_MAX, font, iconSize, radius, space, typo, ui } from "@/theme";
import { Button } from "@/ui/button";
import { GoogleLogo } from "@/ui/google-logo";
import { T, Wordmark } from "@/ui/text";

function SocialButton({ icon, color, label, busy, onPress }: { icon: "apple" | "github" | "google"; color: string; label: string; busy: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => ({
        flex: 1,
        height: 50,
        borderRadius: radius.pill,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: ui.card,
        borderWidth: border.hair,
        borderColor: ui.line,
        opacity: busy ? 0.5 : pressed ? 0.8 : 1,
      })}
    >
      {icon === "google" ? <GoogleLogo size={18} /> : <FontAwesome name={icon} size={19} color={color} />}
    </Pressable>
  );
}

type Provider = "apple" | "github" | "google";

/** 整宽的登录按钮 (海外版): 黑色主按钮一个, 其余白底细边框; 图标 + 文字 */
function ProviderPill({ provider, label, dark, busy, onPress }: { provider: Provider; label: string; dark?: boolean; busy: boolean; onPress: () => void }) {
  const fg = dark ? ui.onFill : ui.ink;
  return (
    <Pressable
      accessibilityRole="button"
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => ({
        height: 54,
        borderRadius: radius.pill,
        flexDirection: "row",
        gap: space[2],
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: dark ? ui.fill : ui.card,
        borderWidth: dark ? 0 : 1,
        borderColor: ui.line,
        opacity: busy ? 0.5 : pressed ? 0.85 : 1,
      })}
    >
      {provider === "google" ? <GoogleLogo size={18} /> : <FontAwesome name={provider} size={19} color={fg} />}
      <T variant="body" color={fg} style={{ fontFamily: font.medium, ...typo[16] }}>{label}</T>
    </Pressable>
  );
}

/** 最下面一行的小字入口 (海外版的 GitHub、中国大陆手机号) */
function SmallLink({ icon, label, onPress, busy }: { icon: ReactNode; label: string; onPress: () => void; busy: boolean }) {
  return (
    <Pressable accessibilityRole="button" disabled={busy} onPress={onPress} hitSlop={8} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: space[1.5], opacity: busy ? 0.5 : pressed ? 0.6 : 1 })}>
      {icon}
      <T variant="small" style={{ ...typo[13] }}>{label}</T>
    </Pressable>
  );
}

/** 系统设置里的地区是不是中国大陆 (取不到当作不是) */
function inMainlandChina(): boolean {
  return getLocales()[0]?.regionCode === "CN";
}

export default function Login() {
  const t = useT();
  const l = t.mobile.login;
  const insets = useSafeAreaInsets();
  // iPad 上整页是居中的一栏 (theme 的 column)
  const window = useWindowDimensions();
  const width = Math.min(window.width, COLUMN_MAX);
  const height = window.height;
  const [apple, setApple] = useState(false);
  const [busy, setBusy] = useState<null | "apple" | "github" | "google">(null);
  const [error, setError] = useState<string | null>(null);
  const [mainland] = useState(inMainlandChina);

  useEffect(() => {
    if (Platform.OS === "ios") appleSignInAvailable().then(setApple);
    saveSetting(INTRO_SEEN_KEY, "1").catch(() => null);
  }, []);

  async function run(kind: "apple" | "github" | "google", action: () => Promise<unknown>) {
    setBusy(kind);
    setError(null);
    try {
      await action();
    } catch (e) {
      if (!(e instanceof SignInCancelled)) setError(errorText(e, t, t.auth.errors.failed));
    } finally {
      setBusy(null);
    }
  }

  const signIn = {
    apple: () => run("apple", signInWithApple),
    github: () => run("github", () => signInWithProvider("github")),
    google: () => run("google", () => signInWithProvider("google")),
  };

  return (
    <View style={{ flex: 1, backgroundColor: ui.paper }}>
      <View style={{ flex: 1, ...column }}>
        <LoginArt width={width} height={Math.round(Math.min(width, height * 0.45))} />
        <View style={{ flex: 1, alignItems: "center", paddingTop: space[8], paddingHorizontal: space[5], paddingBottom: insets.bottom + space[3] }}>
          <Wordmark size={36} />
          <T variant="small" color={alpha(ui.ink, alphas[60])} style={{ marginTop: space[2], ...typo[15], textAlign: "center" }}>{l.sub}</T>
          <View style={{ flex: 1 }} />
          <View style={{ alignSelf: "stretch", gap: space[2] }}>
            {error && <T variant="small" color={ui.danger} style={{ textAlign: "center" }}>{error}</T>}
            {mainland ? (
              <>
                <Button label={l.phone} height={54} onPress={() => router.push("/phone")} />
                <View style={{ flexDirection: "row", gap: space[2] }}>
                  {apple && <SocialButton icon="apple" color={ui.ink} label={t.auth.continueWithApple} busy={busy !== null} onPress={signIn.apple} />}
                  <SocialButton icon="github" color={ui.ink} label={t.auth.continueWithGithub} busy={busy !== null} onPress={signIn.github} />
                  <SocialButton icon="google" color={ui.ink} label={t.auth.continueWithGoogle} busy={busy !== null} onPress={signIn.google} />
                </View>
              </>
            ) : (
              <>
                {apple && <ProviderPill provider="apple" label={t.auth.continueWithApple} dark busy={busy !== null} onPress={signIn.apple} />}
                <ProviderPill provider="google" label={t.auth.continueWithGoogle} dark={!apple} busy={busy !== null} onPress={signIn.google} />
                <View style={{ flexDirection: "row", justifyContent: "center", gap: space[5], marginTop: space[1] }}>
                  <SmallLink icon={<FontAwesome name="github" size={15} color={ui.graphite} />} label="GitHub" busy={busy !== null} onPress={signIn.github} />
                  <SmallLink icon={<Feather name="smartphone" size={iconSize[14]} color={ui.graphite} />} label={l.phoneChina} busy={busy !== null} onPress={() => router.push("/phone")} />
                </View>
              </>
            )}
            <T variant="small" color={ui.soft} style={{ marginTop: space[0.5], textAlign: "center", ...typo[12] }}>{l.privacy}</T>
          </View>
        </View>
      </View>
    </View>
  );
}
