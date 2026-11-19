/**
 * 模型和用量: 从「我的」点进来. 和网页设置页的「Model & usage」同一套接口、同一套文案 (settings.*):
 *   免费回答   今天还剩几次 (大数字 + 进度条), 几小时后重置, 用的是哪个模型
 *   自己的模型 已存的 key (服务商, 模型, 尾号; 可以删) + 先用谁; 下面是填写 / 更换 key 的表单
 *   本月用量   免费回答和自己的 key 分开: 回答了几次, 用了多少 token
 * 保存 key 时后端会先用它真的请求一次, 通过了才存 (所以按钮叫「保存并验证」).
 * key 输入框用 secureTextEntry: 显示成圆点, 输入法也不会记住它.
 */

import type { LlmSettings, UsageSummary } from "@askfolio/core/api";
import { ErrorCode, errorMessage, isApiError } from "@askfolio/core/api";
import { Feather } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Alert, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getLlmSettings, getUsage, removeCredential, saveCredential, setPreferOwnKey } from "@/api/client";
import { useT } from "@/i18n";
import { font, ui } from "@/theme";
import { Button } from "@/ui/button";
import { IndexCard } from "@/ui/paper";
import { Rich, T } from "@/ui/text";

type ProviderId = LlmSettings["providers"][number]["id"];

// 12345 → 12.3K: token 数动辄上万, 精确到个位没有意义 (和网页同一个写法)
const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });

const INPUT = { height: 46, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1, borderColor: ui.line, backgroundColor: ui.paper, fontSize: 15, fontFamily: font.regular, color: ui.ink } as const;

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <View style={{ marginTop: 30 }}>
      <T variant="section" style={{ fontSize: 18 }}>{title}</T>
      {description ? <T variant="small" style={{ marginTop: 3, lineHeight: 19 }}>{description}</T> : null}
      <View style={{ marginTop: 12 }}>{children}</View>
    </View>
  );
}

function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={{ height: 34, paddingHorizontal: 13, borderRadius: 999, justifyContent: "center", backgroundColor: on ? ui.ink : ui.paper, borderWidth: 1, borderColor: on ? ui.ink : ui.line }}
    >
      <T variant="small" color={on ? "#fff" : ui.ink} style={{ fontSize: 13 }}>{label}</T>
    </Pressable>
  );
}

export default function ModelSettings() {
  const t = useT();
  const s = t.settings;
  const insets = useSafeAreaInsets();
  const [llm, setLlm] = useState<LlmSettings | null>(null);
  const [usage, setUsage] = useState<UsageSummary | null>(null);

  const load = useCallback(() => {
    getLlmSettings().then(setLlm).catch(() => null);
    getUsage().then(setUsage).catch(() => null);
  }, []);
  useFocusEffect(load);

  const free = llm?.free_turns;
  const cred = llm?.credential;

  function confirmRemove() {
    Alert.alert(s.ownKey.removeTitle, s.ownKey.removeDescription, [
      { text: t.kb.form.cancel, style: "cancel" },
      { text: s.ownKey.removeKey, style: "destructive", onPress: () => removeCredential().then(setLlm).catch(() => null) },
    ]);
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: ui.paper }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingTop: insets.top + 8, paddingHorizontal: 22, paddingBottom: insets.bottom + 40 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.mobile.phone.back}
          onPress={() => router.back()}
          style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: ui.card, borderWidth: 1, borderColor: ui.line }}
        >
          <Feather name="chevron-left" size={20} color={ui.ink} />
        </Pressable>
        <T variant="display" style={{ marginTop: 22, fontSize: 32, lineHeight: 36 }}>{t.mobile.me.modelUsage}</T>

        {/* 免费回答 */}
        <Section title={s.sections.free.title} description={s.sections.free.description}>
          <IndexCard>
            {!free ? null : !free.available ? (
              <Rich text={s.freeTurns.unavailable} style={{ fontSize: 14, lineHeight: 20 }} />
            ) : (
              <>
                <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" }}>
                  <T variant="small" style={{ fontSize: 14 }}>
                    <T variant="display" style={{ fontSize: 30, lineHeight: 34 }}>{Math.max(0, free.limit - free.used)}</T>
                    {s.freeTurns.remaining(free.limit).after}
                  </T>
                  <T variant="eyebrow" style={{ fontSize: 10, textTransform: "none" }}>
                    {s.freeTurns.resetsIn(Math.max(1, Math.ceil((Date.parse(free.resets_at) - Date.now()) / 3_600_000)))}
                  </T>
                </View>
                <View style={{ marginTop: 12, height: 8, borderRadius: 4, backgroundColor: ui.paper, overflow: "hidden" }}>
                  <View style={{ height: 8, borderRadius: 4, backgroundColor: ui.brand, width: `${free.limit > 0 ? Math.min(100, (free.used / free.limit) * 100) : 100}%` }} />
                </View>
                <T variant="small" style={{ marginTop: 10, fontSize: 12.5 }}>
                  {s.freeTurns.answeredBy}
                  <T variant="small" style={{ fontFamily: font.mono, fontSize: 12 }}>{free.model}</T>
                </T>
              </>
            )}
          </IndexCard>
        </Section>

        {/* 自己的模型 */}
        <Section title={s.sections.ownModel.title} description={s.sections.ownModel.description}>
          {cred && llm && (
            <IndexCard style={{ marginBottom: 12 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <T variant="body" style={{ fontFamily: font.medium }}>{llm.providers.find((p) => p.id === cred.provider)?.name ?? cred.provider}</T>
                  <T variant="small" numberOfLines={1} style={{ marginTop: 2, fontFamily: font.mono, fontSize: 12 }}>
                    {cred.model} · {s.ownKey.keyEnding(cred.key_last4)}
                  </T>
                </View>
                <Button variant="plain" label={s.ownKey.removeKey} color={ui.danger} height={36} onPress={confirmRemove} />
              </View>
              <T variant="eyebrow" style={{ marginTop: 16 }}>{s.ownKey.preferenceLegend}</T>
              <View style={{ marginTop: 8, gap: 8 }}>
                {(["free", "own"] as const).map((key) => {
                  const on = (key === "own") === llm.prefer_own_key;
                  const option = s.ownKey.preferences[key];
                  return (
                    <Pressable
                      key={key}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: on }}
                      onPress={() => !on && setPreferOwnKey(key === "own").then(setLlm).catch(() => null)}
                      style={{ flexDirection: "row", gap: 12, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: on ? ui.ink : ui.line, backgroundColor: on ? ui.card : ui.paper }}
                    >
                      <View style={{ marginTop: 2, width: 18, height: 18, borderRadius: 9, borderWidth: on ? 5.5 : 1.5, borderColor: on ? ui.ink : ui.off }} />
                      <View style={{ flex: 1 }}>
                        <T variant="body" style={{ fontFamily: font.medium, fontSize: 14.5 }}>{option.label}</T>
                        <T variant="small" style={{ marginTop: 2 }}>{option.description}</T>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            </IndexCard>
          )}
          {/* key: 存了新的 (updated_at 变了) 就重新挂载, 清空输入框 */}
          {llm && <CredentialForm key={cred?.updated_at ?? "none"} settings={llm} onSaved={setLlm} />}
        </Section>

        {/* 本月用量 */}
        {usage && (
          <Section title={s.sections.month.title} description={s.sections.month.description(usage.since)}>
            <IndexCard>
              <View style={{ flexDirection: "row", gap: 16 }}>
                {([["free", usage.free], ["ownKey", usage.own_key]] as const).map(([key, data]) => (
                  <View key={key} style={{ flex: 1 }}>
                    <T variant="small">{s.usage[key]}</T>
                    <T variant="small" style={{ marginTop: 6 }}>
                      <T variant="display" style={{ fontSize: 28, lineHeight: 32 }}>{data.answers}</T> {s.usage.answers(data.answers)}
                    </T>
                    <T variant="small" style={{ marginTop: 6, fontFamily: font.mono, fontSize: 11.5 }}>
                      {s.usage.tokens(compact.format(data.input_tokens), compact.format(data.output_tokens))}
                    </T>
                  </View>
                ))}
              </View>
            </IndexCard>
          </Section>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** 填写 / 更换 key: 选服务商 → 模型 (可以手填, 下面一排常用的点一下填进去) → 粘贴 key → 保存并验证 */
function CredentialForm({ settings, onSaved }: { settings: LlmSettings; onSaved: (s: LlmSettings) => void }) {
  const t = useT();
  const o = t.settings.ownKey;
  const { credential, providers } = settings;
  const [providerId, setProviderId] = useState<ProviderId>(credential?.provider ?? providers[0].id);
  const provider = providers.find((p) => p.id === providerId) ?? providers[0];
  // 同一个服务商时 key 可以留空 (沿用已存的那把); 换了服务商必须填新的
  const keepsKey = credential?.provider === providerId;
  const [model, setModel] = useState(keepsKey ? credential.model : provider.models[0]);
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function pickProvider(id: ProviderId) {
    setProviderId(id);
    const next = providers.find((p) => p.id === id)!;
    setModel(credential?.provider === id ? credential.model : next.models[0]);
    setKey("");
    setError(null);
  }

  async function save() {
    if (!model.trim()) return setError(o.modelRequired);
    setBusy(true);
    setError(null);
    try {
      onSaved(await saveCredential({ provider: providerId, model: model.trim(), api_key: key.trim() || null }));
    } catch (e) {
      setError(isApiError(e, ErrorCode.USER_LLM_REJECTED) ? o.keyRejected : isApiError(e) ? errorMessage(e, t) : t.auth.errors.failed);
    } finally {
      setBusy(false);
    }
  }

  return (
    <IndexCard>
      <T variant="body" style={{ fontFamily: font.medium }}>{credential ? o.changeTitle : o.addTitle}</T>

      <T variant="eyebrow" style={{ marginTop: 16 }}>{o.provider}</T>
      <View style={{ marginTop: 8, flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {providers.map((p) => (
          <Chip key={p.id} label={p.name} on={p.id === providerId} onPress={() => pickProvider(p.id)} />
        ))}
      </View>

      <T variant="eyebrow" style={{ marginTop: 16 }}>{o.model}</T>
      <TextInput
        value={model}
        onChangeText={setModel}
        autoCapitalize="none"
        autoCorrect={false}
        accessibilityLabel={o.model}
        style={[INPUT, { marginTop: 8, fontFamily: font.mono, fontSize: 13.5 }]}
      />
      <View style={{ marginTop: 8, flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {provider.models.map((m) => (
          <Pressable key={m} onPress={() => setModel(m)} style={{ paddingVertical: 5, paddingHorizontal: 9, borderRadius: 7, backgroundColor: model === m ? ui.tab.lilac : ui.paper }}>
            <T variant="small" color={model === m ? ui.brand : ui.graphite} style={{ fontFamily: font.mono, fontSize: 11.5 }}>{m}</T>
          </Pressable>
        ))}
      </View>

      <T variant="eyebrow" style={{ marginTop: 16 }}>{o.apiKey}</T>
      <TextInput
        value={key}
        onChangeText={setKey}
        secureTextEntry
        autoCapitalize="none"
        autoCorrect={false}
        textContentType="none"
        placeholder={keepsKey ? o.keepPlaceholder(credential.key_last4) : o.pastePlaceholder}
        placeholderTextColor={ui.soft}
        accessibilityLabel={o.apiKey}
        style={[INPUT, { marginTop: 8 }]}
      />
      <T variant="small" style={{ marginTop: 8, lineHeight: 18 }}>
        {o.keyHint}{" "}
        <T variant="small" color={ui.brand} onPress={() => Linking.openURL(provider.key_url)}>{o.getKey}</T>
      </T>

      {error && <T variant="small" color={ui.danger} style={{ marginTop: 10 }}>{error}</T>}
      <View style={{ marginTop: 16, flexDirection: "row" }}>
        <Button label={busy ? o.verifying : o.save} busy={busy} disabled={busy || (!keepsKey && !key.trim())} height={44} onPress={save} />
      </View>
    </IndexCard>
  );
}
