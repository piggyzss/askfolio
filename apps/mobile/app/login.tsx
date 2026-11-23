/**
 * 登录 (介绍和登录分开, 理由见 docs/product/design-log.md):
 *   上半屏淡紫 + 一只大 Folio (intro-art.tsx 的 LoginArt), 下面字标 + 一句话;
 *   底部黑色「手机号登录」+ 一排第三方登录 (Apple 只在 iPhone 上) + 一行隐私说明.
 * 从介绍页的「跳过」/「开始使用」进来; 来过这一页就记在本机, 以后 (比如退出登录后) 直接到这里, 不再放介绍 (app/index.tsx).
 */

import { FontAwesome } from "@expo/vector-icons";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Platform, Pressable, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { appleSignInAvailable, signInWithApple } from "@/auth/apple";
import { errorText } from "@/api/error-text";
import { SignInCancelled, signInWithProvider } from "@/auth/oauth";
import { saveSetting } from "@/auth/storage";
import { LoginArt } from "@/features/welcome/intro-art";
import { INTRO_SEEN_KEY } from "@/features/welcome/seen";
import { useT } from "@/i18n";
import { alpha, radius, ui } from "@/theme";
import { Button } from "@/ui/button";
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
        borderWidth: 1,
        borderColor: ui.line,
        opacity: busy ? 0.5 : pressed ? 0.8 : 1,
      })}
    >
      <FontAwesome name={icon} size={icon === "google" ? 17 : 19} color={color} />
    </Pressable>
  );
}

export default function Login() {
  const t = useT();
  const l = t.mobile.login;
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [apple, setApple] = useState(false);
  const [busy, setBusy] = useState<null | "apple" | "github" | "google">(null);
  const [error, setError] = useState<string | null>(null);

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

  return (
    <View style={{ flex: 1, backgroundColor: ui.paper }}>
      <LoginArt width={width} height={Math.round(Math.min(width, height * 0.45))} />
      <View style={{ flex: 1, alignItems: "center", paddingTop: 30, paddingHorizontal: 22, paddingBottom: insets.bottom + 14 }}>
        <Wordmark size={36} />
        <T variant="small" color={alpha(ui.ink, 0.6)} style={{ marginTop: 10, fontSize: 14.5, lineHeight: 21, textAlign: "center" }}>{l.sub}</T>
        <View style={{ flex: 1 }} />
        <View style={{ alignSelf: "stretch", gap: 10 }}>
          {error && <T variant="small" color={ui.danger} style={{ textAlign: "center" }}>{error}</T>}
          <Button label={l.phone} height={54} onPress={() => router.push("/phone")} />
          <View style={{ flexDirection: "row", gap: 10 }}>
            {apple && <SocialButton icon="apple" color={ui.ink} label={t.auth.continueWithApple} busy={busy !== null} onPress={() => run("apple", signInWithApple)} />}
            <SocialButton icon="github" color={ui.ink} label={t.auth.continueWithGithub} busy={busy !== null} onPress={() => run("github", () => signInWithProvider("github"))} />
            <SocialButton icon="google" color="#4285F4" label={t.auth.continueWithGoogle} busy={busy !== null} onPress={() => run("google", () => signInWithProvider("google"))} />
          </View>
          <T variant="small" color={ui.soft} style={{ marginTop: 2, textAlign: "center", fontSize: 12 }}>{l.privacy}</T>
        </View>
      </View>
    </View>
  );
}
