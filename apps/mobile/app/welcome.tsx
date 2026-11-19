/**
 * 欢迎 / 登录 (设计稿 apps/mobile/design/welcome.png):
 *   上面三张微微交叠的卡, 讲清楚这个 App 做什么: 白卡 01 上传 (文件名 + 已切好几节) → 黄卡 02 提问 (提问气泡 + 带出处的回答)
 *   → 紫卡 03 练习 (一道选择题, 对的打勾); 三张往左右歪, 不用连线; 右上角紫色 Folio
 *   下面: 标题 + 灰色第二行, 一句说明; 黑色「手机号登录」(往右滑或直接点都行); 第三方登录; 一行隐私说明.
 */

import { errorMessage, isApiError } from "@askfolio/core/api";
import { FontAwesome } from "@expo/vector-icons";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Animated, PanResponder, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { Art, folio } from "@/art/art";
import { appleSignInAvailable, signInWithApple } from "@/auth/apple";
import { SignInCancelled, signInWithProvider } from "@/auth/oauth";
import { useT } from "@/i18n";
import { font, shadow, ui } from "@/theme";
import { Cite } from "@/ui/paper";
import { T } from "@/ui/text";

/** 「手机号登录」: 白色圆钮往右滑到头 (或者直接点整条) 就打开手机号登录 */
function PhoneSlider({ label, onDone }: { label: string; onDone: () => void }) {
  const [width, setWidth] = useState(0);
  const x = useRef(new Animated.Value(0)).current;
  const max = Math.max(0, width - 46 - 10);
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
      style={{ height: 56, borderRadius: 999, backgroundColor: ui.ink, padding: 5, justifyContent: "center" }}
    >
      <Text style={{ position: "absolute", left: 68, color: "#fff", fontSize: 16, fontFamily: font.medium }}>{label}</Text>
      <Animated.View
        {...pan.panHandlers}
        style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", transform: [{ translateX: x }] }}
      >
        <Svg width={18} height={18} viewBox="0 0 24 24"><Path d="M5 12h14M13 6l6 6-6 6" stroke={ui.ink} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" fill="none" /></Svg>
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
        height: 50,
        borderRadius: 999,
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

export default function Welcome() {
  const t = useT();
  const w = t.mobile.welcome;
  const insets = useSafeAreaInsets();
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
    <ScrollView style={{ flex: 1, backgroundColor: ui.paper }} contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + 14, paddingHorizontal: 24, paddingBottom: insets.bottom + 12 }}>
      <T variant="eyebrow">{w.eyebrow}</T>
      <Demo />
      <View style={{ marginTop: 18 }}>
        <T variant="display" style={{ fontSize: 34, lineHeight: 38 }}>{w.title}</T>
        <T variant="display" color={ui.soft} style={{ fontSize: 34, lineHeight: 38 }}>{w.titleSoft}</T>
        <T variant="small" style={{ marginTop: 10, fontSize: 14.5, lineHeight: 21 }}>{w.sub}</T>
        {error && <T variant="small" color={ui.danger} style={{ marginTop: 10 }}>{error}</T>}
        <View style={{ marginTop: 22 }}>
          <PhoneSlider label={w.phone} onDone={() => router.push("/phone")} />
          <View style={{ marginTop: 12, flexDirection: "row", gap: 10 }}>
            {apple && <SocialButton icon="apple" color={ui.ink} label={t.auth.continueWithApple} busy={busy !== null} onPress={() => run("apple", signInWithApple)} />}
            <SocialButton icon="github" color={ui.ink} label={t.auth.continueWithGithub} busy={busy !== null} onPress={() => run("github", () => signInWithProvider("github"))} />
            <SocialButton icon="google" color="#4285F4" label={t.auth.continueWithGoogle} busy={busy !== null} onPress={() => run("google", () => signInWithProvider("google"))} />
          </View>
          <T variant="small" color={ui.soft} style={{ marginTop: 14, textAlign: "center", fontSize: 12 }}>{w.privacy}</T>
        </View>
      </View>
    </ScrollView>
  );
}

/** 三张微微交叠的卡: 上传 → 提问 → 练习. 每张只压住上一张的边, 字都不挡 */
function Demo() {
  const d = useT().mobile.welcome.demo;
  const card = { position: "absolute", borderRadius: 14, borderWidth: 1, padding: 12, boxShadow: shadow.card } as const;
  const eyebrow = (text: string, color?: string) => <T variant="eyebrow" style={{ fontSize: 10 }} color={color}>{text}</T>;
  const check = (color: string) => (
    <Svg width={12} height={12} viewBox="0 0 24 24"><Path d="M5 12.5l4.5 4.5L19 7.5" stroke={color} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" fill="none" /></Svg>
  );
  return (
    <View style={{ height: 330, marginTop: 14 }}>
      <View pointerEvents="none" style={{ position: "absolute", right: 14, top: 0, transform: [{ rotate: "10deg" }] }}>
        <Art name={folio("lilac", "happy")} width={64} />
      </View>
      {/* 01 上传 */}
      <View style={[card, { left: 0, top: 22, width: 214, backgroundColor: ui.card, borderColor: ui.line, transform: [{ rotate: "-4deg" }] }]}>
        {eyebrow(d.upload)}
        <View style={{ marginTop: 9, flexDirection: "row", alignItems: "center", gap: 9 }}>
          <View style={{ width: 30, height: 30, borderRadius: 9, backgroundColor: ui.tab.lilac, alignItems: "center", justifyContent: "center" }}>
            <Svg width={13} height={13} viewBox="0 0 24 24"><Path d="M12 16V5M7 10l5-5 5 5M5 19h14" stroke={ui.brand} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" fill="none" /></Svg>
          </View>
          <View style={{ flex: 1 }}>
            <T variant="small" color={ui.ink} numberOfLines={1} style={{ fontFamily: font.medium }}>{d.file}</T>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              {check(ui.ok)}
              <T variant="small" style={{ fontSize: 11.5 }}>{d.ready}</T>
            </View>
          </View>
        </View>
      </View>
      {/* 02 提问 */}
      <View style={[card, { left: 146, top: 100, width: 192, paddingBottom: 22, backgroundColor: ui.note.bg, borderColor: ui.note.line, transform: [{ rotate: "4deg" }] }]}>
        {eyebrow(d.ask)}
        <View style={{ marginTop: 7, marginLeft: 22, backgroundColor: ui.ink, borderRadius: 16, borderBottomRightRadius: 4, paddingVertical: 8, paddingHorizontal: 11 }}>
          <T variant="small" color="#ffffff" style={{ fontSize: 12.5 }}>{d.question}</T>
        </View>
        <Text style={{ marginTop: 7, fontSize: 12.5, lineHeight: 17, fontFamily: font.regular, color: ui.ink }}>
          {d.answer} <Cite n={1} />
        </Text>
      </View>
      {/* 03 练习 */}
      <View style={[card, { left: 18, top: 200, width: 200, backgroundColor: ui.brand, borderColor: ui.brand, boxShadow: shadow.deck, transform: [{ rotate: "-4deg" }] }]}>
        {eyebrow(d.practice, "rgba(255,255,255,0.72)")}
        <T variant="small" color="#ffffff" style={{ marginTop: 5, fontSize: 13 }}>{d.quiz}</T>
        <View style={{ marginTop: 6, height: 27, borderRadius: 8, backgroundColor: "#ffffff", flexDirection: "row", alignItems: "center", gap: 7, paddingHorizontal: 9 }}>
          <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: "#3fae7a", alignItems: "center", justifyContent: "center" }}>{check("#ffffff")}</View>
          <T variant="small" color={ui.ink} style={{ fontSize: 12 }}>{d.right}</T>
        </View>
        <View style={{ marginTop: 6, height: 27, borderRadius: 8, borderWidth: 1, borderColor: "rgba(255,255,255,0.3)", flexDirection: "row", alignItems: "center", gap: 7, paddingHorizontal: 9 }}>
          <View style={{ width: 14, height: 14, borderRadius: 7, borderWidth: 1.5, borderColor: "rgba(255,255,255,0.5)" }} />
          <T variant="small" color="rgba(255,255,255,0.85)" style={{ fontSize: 12 }}>{d.wrong}</T>
        </View>
      </View>
    </View>
  );
}
