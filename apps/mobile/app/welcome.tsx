/**
 * 欢迎 / 登录 (设计稿定下来的): 背景是开屏那层光晕; 上面三步依次动起来 (上传 → 提问 → 做题);
 * 下面左对齐的文案; 黑色的「手机号登录」(往右滑或直接点都行); 三个第三方登录; 一行隐私说明.
 */

import { errorMessage, isApiError } from "@askfolio/core/api";
import { FontAwesome } from "@expo/vector-icons";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Animated, PanResponder, Platform, Pressable, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { appleSignInAvailable, signInWithApple } from "@/auth/apple";
import { SignInCancelled, signInWithProvider } from "@/auth/oauth";
import { WelcomeSteps } from "@/features/welcome/steps";
import { useT } from "@/i18n";
import { font, shadow, ui } from "@/theme";
import { AuraBackground } from "@/ui/backgrounds";
import { Rich, T } from "@/ui/text";

/** 「手机号登录」: 白色圆钮往右滑到头 (或者直接点整条) 就打开手机号登录 */
function PhoneSlider({ label, onDone }: { label: string; onDone: () => void }) {
  const [width, setWidth] = useState(0);
  const x = useRef(new Animated.Value(0)).current;
  const max = Math.max(0, width - 48 - 10);
  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 4,
      onPanResponderMove: (_, g) => x.setValue(Math.min(Math.max(0, g.dx), maxRef.current)),
      onPanResponderRelease: (_, g) => {
        const done = g.dx > maxRef.current * 0.7;
        Animated.spring(x, { toValue: done ? maxRef.current : 0, useNativeDriver: true, bounciness: 4 }).start(() => {
          if (done) {
            onDone();
            x.setValue(0);
          }
        });
      },
    }),
  ).current;
  const maxRef = useRef(max);
  maxRef.current = max;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onDone}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={{ height: 58, borderRadius: 999, backgroundColor: ui.ink, padding: 5, justifyContent: "center", boxShadow: shadow.button }}
    >
      <Text style={{ position: "absolute", left: 0, right: 0, textAlign: "center", color: "#fff", fontSize: 15, fontFamily: font.regular }}>{label}</Text>
      <Text style={{ position: "absolute", right: 20, color: "rgba(255,255,255,0.35)", fontSize: 14, letterSpacing: -2 }}>›››</Text>
      <Animated.View
        {...pan.panHandlers}
        style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", transform: [{ translateX: x }] }}
      >
        <FontAwesome name="mobile" size={22} color={ui.ink} />
      </Animated.View>
    </Pressable>
  );
}

function SocialButton({ icon, color, label, busy, onPress }: { icon: "apple" | "github" | "google"; color: string; label: string; busy: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => ({
        flex: 1,
        height: 52,
        borderRadius: 999,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "rgba(255,255,255,0.8)",
        borderWidth: 1,
        borderColor: "#fff",
        boxShadow: shadow.soft,
        opacity: busy ? 0.5 : pressed ? 0.8 : 1,
      })}
    >
      <FontAwesome name={icon} size={icon === "google" ? 17 : 19} color={color} />
    </Pressable>
  );
}

export default function Welcome() {
  const t = useT();
  const w = t.mobile.welcome;
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [apple, setApple] = useState(false);
  const [busy, setBusy] = useState<null | "apple" | "github" | "google">(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (Platform.OS === "ios") appleSignInAvailable().then(setApple);
  }, []);

  async function run(kind: "apple" | "github" | "google", action: () => Promise<unknown>) {
    setBusy(kind);
    setError(null);
    try {
      await action();
    } catch (e) {
      if (!(e instanceof SignInCancelled)) setError(isApiError(e) ? errorMessage(e, t) : t.auth.errors.failed);
    } finally {
      setBusy(null);
    }
  }

  return (
    <View style={{ flex: 1 }}>
      <AuraBackground />
      <View style={{ paddingTop: insets.top + 24 }}>
        <WelcomeSteps width={width} />
      </View>
      <View style={{ flex: 1, justifyContent: "flex-end", paddingHorizontal: 28, paddingBottom: insets.bottom + 12 }}>
        <T variant="tiny" color={ui.soft} style={{ letterSpacing: 1 }}>{w.eyebrow}</T>
        <Rich text={w.title} variant="display" style={{ marginTop: 10, fontSize: 28, lineHeight: 38 }} />
        <T variant="small" style={{ marginTop: 10, fontSize: 14, lineHeight: 22 }}>{w.sub}</T>
        {error && <T variant="small" color={ui.art.coral} style={{ marginTop: 10 }}>{error}</T>}
        <View style={{ marginTop: 22, marginHorizontal: -6 }}>
          <PhoneSlider label={w.phone} onDone={() => router.push("/phone")} />
          <View style={{ marginTop: 12, flexDirection: "row", gap: 12 }}>
            {apple && <SocialButton icon="apple" color={ui.text} label={t.auth.continueWithApple} busy={busy !== null} onPress={() => run("apple", signInWithApple)} />}
            <SocialButton icon="github" color={ui.text} label={t.auth.continueWithGithub} busy={busy !== null} onPress={() => run("github", () => signInWithProvider("github"))} />
            <SocialButton icon="google" color="#4285F4" label={t.auth.continueWithGoogle} busy={busy !== null} onPress={() => run("google", () => signInWithProvider("google"))} />
          </View>
          <T variant="tiny" color={ui.soft} style={{ marginTop: 14, textAlign: "center" }}>{w.privacy}</T>
        </View>
      </View>
    </View>
  );
}
