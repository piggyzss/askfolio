/**
 * 手机号登录: 从欢迎页的「手机号登录」滑上来. 填号码 → 获取验证码 → 填验证码 → 登录.
 * 登录成功后不用手动跳转: 登录状态一变, 根布局的 guard 换过来, 自动进首页.
 */

import { errorMessage, isApiError } from "@askfolio/core/api";
import { isMainlandMobile, normalizePhone } from "@askfolio/core/phone";
import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { sendPhoneCode, signInWithPhone } from "@/api/client";
import { useT } from "@/i18n";
import { font, ui } from "@/theme";
import { AuraBackground } from "@/ui/backgrounds";
import { Button } from "@/ui/button";
import { Field } from "@/ui/field";
import { Frost } from "@/ui/frost";
import { Rich, T } from "@/ui/text";

export default function Phone() {
  const t = useT();
  const p = t.auth.phone;
  const insets = useSafeAreaInsets();
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [wait, setWait] = useState(0); // 还要等几秒才能重发
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState<null | "code" | "sign-in">(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  const number = normalizePhone(phone);

  async function run(kind: "code" | "sign-in", action: () => Promise<unknown>) {
    setBusy(kind);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(isApiError(e) ? errorMessage(e, t) : t.auth.errors.failed);
    } finally {
      setBusy(null);
    }
  }

  function getCode() {
    if (!isMainlandMobile(number)) return setError(p.invalidPhone);
    run("code", async () => {
      const { resend_after } = await sendPhoneCode(number);
      setSent(true);
      setWait(resend_after);
    });
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <AuraBackground />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: insets.bottom + 24, paddingHorizontal: 22 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.mobile.phone.back}
          onPress={() => router.back()}
          style={{ width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.7)", borderWidth: 1, borderColor: "#fff" }}
        >
          <Feather name="chevron-down" size={22} color={ui.text} />
        </Pressable>
        <View style={{ marginTop: 28, paddingHorizontal: 4 }}>
          <T variant="tiny" color={ui.soft} style={{ letterSpacing: 1 }}>{t.auth.login.eyebrow}</T>
          <T variant="display" style={{ marginTop: 10, fontSize: 28 }}>{t.mobile.phone.title}</T>
          <Rich text={t.auth.login.description} variant="small" style={{ marginTop: 8, fontSize: 14, lineHeight: 22 }} />
        </View>

        <Frost radius={28} style={{ marginTop: 28 }}>
          <View style={{ padding: 16, gap: 12 }}>
            <Field
              prefix={p.prefix}
              placeholder={p.placeholder}
              keyboardType="phone-pad"
              textContentType="telephoneNumber"
              autoComplete="tel"
              value={phone}
              onChangeText={setPhone}
              accessibilityLabel={p.label}
              trailing={
                <Pressable onPress={getCode} disabled={wait > 0 || busy !== null} style={{ paddingHorizontal: 14, height: 40, justifyContent: "center", borderRadius: 999 }}>
                  <Text style={{ fontSize: 14, fontFamily: font.regular, color: wait > 0 ? ui.soft : ui.brand }}>{wait > 0 ? p.resendIn(wait) : p.getCode}</Text>
                </Pressable>
              }
            />
            <Field
              placeholder={p.codePlaceholder}
              keyboardType="number-pad"
              textContentType="oneTimeCode"
              autoComplete="sms-otp"
              maxLength={6}
              value={code}
              onChangeText={setCode}
              accessibilityLabel={p.codeLabel}
            />
            {sent && !error && <T variant="small">{p.sent}</T>}
            {error && <T variant="small" color={ui.art.coral}>{error}</T>}
            <Button
              label={p.submit}
              busy={busy === "sign-in"}
              disabled={busy !== null || code.length < 4 || !isMainlandMobile(number)}
              onPress={() => run("sign-in", () => signInWithPhone(number, code))}
            />
            <T variant="tiny" color={ui.soft} style={{ textAlign: "center" }}>{p.newAccount}</T>
          </View>
        </Frost>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
