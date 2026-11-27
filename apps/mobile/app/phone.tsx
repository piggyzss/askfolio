/**
 * 手机号登录: 从登录页的「手机号登录」滑上来.
 *   上面一截淡紫色块 (和登录页同一套, intro-art.tsx 的 PhoneArt): Folio 旁边一个验证码气泡
 *   标题 + 一句说明; 号码是一个白色大胶囊 (+86 | 号码 | 右边小黑胶囊「获取验证码 / 几秒后重发」)
 *   验证码是 6 个格子 (下面压着一个看不见的输入框, 点哪一格都是在它里面输入); 正在填的那格淡紫底 + 紫边
 *   整宽黑色「登录」, 最下面一行隐私说明
 * 登录成功后不用手动跳转: 登录状态一变, 根布局的 guard 换过来, 自动进首页.
 */

import { isMainlandMobile, normalizePhone } from "@askfolio/core/phone";
import { useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, type TextInputInstance, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { sendPhoneCode, signInWithPhone } from "@/api/client";
import { errorText } from "@/api/error-text";
import { PhoneArt } from "@/features/welcome/intro-art";
import { useT } from "@/i18n";
import { alpha, alphas, border, column, COLUMN_MAX, font, pressedOpacity, radius, space, typo, ui } from "@/theme";
import { keyboardTaps } from "@/ui/screen";
import { Button } from "@/ui/button";
import { selectable } from "@/ui/blocks";
import { T } from "@/ui/text";
import { RoundButton } from "@/ui/round-button";

const CODE_LENGTH = 6;

export default function Phone() {
  const t = useT();
  const p = t.auth.phone;
  const m = t.mobile.phone;
  const insets = useSafeAreaInsets();
  const width = Math.min(useWindowDimensions().width, COLUMN_MAX); // iPad 上整页是居中的一栏
  const codeInput = useRef<TextInputInstance>(null);
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [codeFocused, setCodeFocused] = useState(false);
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
      setError(errorText(e, t, t.auth.errors.failed));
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
      codeInput.current?.focus();
    });
  }

  const canGetCode = wait <= 0 && busy === null;

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: ui.paper }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView {...keyboardTaps} contentContainerStyle={{ ...column, paddingBottom: insets.bottom + space[6] }}>
        <View>
          <PhoneArt width={width} height={insets.top + 210} />
          <RoundButton icon="chevron-down" label={t.ui.back} style={{ position: "absolute", top: insets.top + 10, left: 20 }} />
        </View>

        <View style={{ paddingHorizontal: space[5], paddingTop: space[6] }}>
          <T variant="display" style={{ ...typo[30] }}>{m.title}</T>
          <T variant="small" color={alpha(ui.ink, alphas[60])} style={{ marginTop: space[1.5], ...typo[15] }}>{m.sub}</T>

          {/* 号码: 白色大胶囊 */}
          <View style={{ marginTop: space[5], height: 58, borderRadius: radius.pill, backgroundColor: ui.card, borderWidth: border.hair, borderColor: ui.line, flexDirection: "row", alignItems: "center", paddingLeft: space[5], paddingRight: space[1.5] }}>
            <Text style={{ fontFamily: font.mono, ...typo[15], color: ui.ink }}>{p.prefix}</Text>
            <View style={{ width: 1, height: 20, backgroundColor: ui.line, marginHorizontal: space[3] }} />
            <TextInput
              value={phone}
              onChangeText={setPhone}
              placeholder={p.placeholder}
              placeholderTextColor={ui.soft}
              keyboardType="phone-pad"
              textContentType="telephoneNumber"
              autoComplete="tel"
              accessibilityLabel={p.label}
              style={{ flex: 1, minWidth: 0, height: 56, fontFamily: font.mono, ...typo[18], color: ui.ink, letterSpacing: 0.5 }}
            />
            <Pressable
              accessibilityRole="button"
              onPress={getCode}
              disabled={!canGetCode}
              style={({ pressed }) => ({ height: 44, borderRadius: radius.pill, paddingHorizontal: space[3], justifyContent: "center", backgroundColor: canGetCode ? ui.fill : ui.paper, opacity: pressed ? pressedOpacity : 1 })}
            >
              <Text style={{ ...typo[13], fontFamily: font.medium, color: canGetCode ? ui.onFill : ui.graphite }}>{wait > 0 ? p.resendIn(wait) : p.getCode}</Text>
            </Pressable>
          </View>

          {/* 验证码: 6 个格子, 下面压着一个看不见的输入框 */}
          <T variant="small" style={{ marginTop: space[5], marginBottom: space[2] }}>{sent ? m.sentTo(phone.trim()) : p.codeLabel}</T>
          <Pressable onPress={() => codeInput.current?.focus()} accessibilityLabel={p.codeLabel}>
            <View style={{ flexDirection: "row", gap: space[2] }} pointerEvents="none">
              {Array.from({ length: CODE_LENGTH }, (_, i) => {
                const now = codeFocused && i === Math.min(code.length, CODE_LENGTH - 1);
                return (
                  <View
                    key={i}
                    style={{
                      flex: 1,
                      height: 56,
                      borderRadius: radius.md,
                      ...selectable(now),
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Text style={{ fontFamily: font.mono, ...typo[22], color: ui.ink }}>{code[i] ?? ""}</Text>
                  </View>
                );
              })}
            </View>
            <TextInput
              ref={codeInput}
              value={code}
              onChangeText={(v) => setCode(v.replace(/\D/g, "").slice(0, CODE_LENGTH))}
              onFocus={() => setCodeFocused(true)}
              onBlur={() => setCodeFocused(false)}
              keyboardType="number-pad"
              textContentType="oneTimeCode"
              autoComplete="sms-otp"
              maxLength={CODE_LENGTH}
              caretHidden
              style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, opacity: 0.01, color: "transparent" }}
            />
          </Pressable>

          {error && <T variant="small" color={ui.danger} style={{ marginTop: space[3] }}>{error}</T>}

          <View style={{ marginTop: space[6] }}>
            <Button
              label={p.submit}
              height={54}
              busy={busy === "sign-in"}
              disabled={busy !== null || code.length < 4 || !isMainlandMobile(number)}
              onPress={() => run("sign-in", () => signInWithPhone(number, code))}
            />
          </View>
          <T variant="small" color={ui.soft} style={{ marginTop: space[3], textAlign: "center", ...typo[12] }}>{t.mobile.login.privacy}</T>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
