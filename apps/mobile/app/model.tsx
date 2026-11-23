/**
 * 模型和用量: 从「我的」点进来.
 * 和网页设置页的「Model & usage」同一套接口、同一套文案 (settings.*), 方块上的短文案在 mobile.model:
 *   免费回答   奶油黄大方块: 今天还剩几次 (大数字 / 总数), 进度条 (还剩多少), 模型名胶囊, 几小时后重置; 右上角 Folio
 *   本月用量   两块并排: 淡紫 = 免费回答, 天蓝 = 你的 key (回答了几次, 一共多少 token)
 *   自己的模型 已存的 key 一行 (服务商小色块, 模型 · 尾号, 删除) + 「始终用我的 key」开关;
 *              下面服务商是一排胶囊 (最轻, 名字不截断), 再下面模型 / key / 保存并验证
 * 保存 key 时后端会先用它真的请求一次, 通过了才存 (所以按钮叫「保存并验证」).
 * key 输入框用 secureTextEntry: 显示成圆点, 输入法也不会记住它.
 */

import type { LlmSettings, UsageSummary } from "@askfolio/core/api";
import { formatCompact, hoursUntil } from "@askfolio/core/format";
import { freeLeft } from "@askfolio/core/quota";
import { ErrorCode, isApiError } from "@askfolio/core/api";
import { Feather } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Alert, Linking, Pressable, Text, TextInput, View } from "react-native";
import { getLlmSettings, getUsage, removeCredential, saveCredential, setPreferOwnKey } from "@/api/client";
import { errorText } from "@/api/error-text";
import { Art } from "@/art/art";
import { useT } from "@/i18n";
import { alpha, font, radius, ui } from "@/theme";
import { listCard, selectable, Tile, TileStat, tint } from "@/ui/blocks";
import { Button } from "@/ui/button";
import { Rich, T } from "@/ui/text";
import { Screen } from "@/ui/screen";
import { RoundButton } from "@/ui/round-button";

type ProviderId = LlmSettings["providers"][number]["id"];
type Provider = LlmSettings["providers"][number];


const INPUT = { height: 48, paddingHorizontal: 14, borderRadius: radius.md, backgroundColor: ui.paper, fontSize: 15, fontFamily: font.regular, color: ui.ink } as const;

// 服务商的小色块: 名字的第一个字母, 颜色按顺序轮着用
const MARK_COLORS = ["peach", "mint", "sky", "lilac", "butter"] as const;

function ProviderMark({ provider, index, size = 22 }: { provider: Provider; index: number; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: radius.sm, backgroundColor: tint(MARK_COLORS[index % MARK_COLORS.length], 0.45), alignItems: "center", justifyContent: "center" }}>
      <Text style={{ fontFamily: font.medium, fontSize: size * 0.5, color: ui.ink }}>{provider.name.charAt(0).toUpperCase()}</Text>
    </View>
  );
}

/** 开关: 黑底白圆点 (开) / 浅灰底 (关) */
function Switch({ on, onPress, label }: { on: boolean; onPress: () => void; label: string }) {
  return (
    <Pressable accessibilityRole="switch" accessibilityState={{ checked: on }} accessibilityLabel={label} onPress={onPress} hitSlop={8}>
      <View style={{ width: 46, height: 28, borderRadius: radius.pill, backgroundColor: on ? ui.fill : ui.track, padding: 3, alignItems: on ? "flex-end" : "flex-start" }}>
        <View style={{ width: 22, height: 22, borderRadius: radius.pill, backgroundColor: ui.card }} />
      </View>
    </Pressable>
  );
}

export default function ModelSettings() {
  const t = useT();
  const s = t.settings;
  const m = t.mobile.model;
  const [llm, setLlm] = useState<LlmSettings | null>(null);
  const [usage, setUsage] = useState<UsageSummary | null>(null);
  // 删除 key / 切换「始终用我的 key」失败时的一句话 (以前失败了什么都不显示)
  const [note, setNote] = useState<string | null>(null);
  const change = (action: () => Promise<LlmSettings>) => {
    setNote(null);
    action()
      .then(setLlm)
      .catch((e) => setNote(errorText(e, t)));
  };

  const load = useCallback(() => {
    getLlmSettings().then(setLlm).catch(() => null);
    getUsage().then(setUsage).catch(() => null);
  }, []);
  useFocusEffect(load);

  const free = llm?.free_turns;
  const cred = llm?.credential;
  const left = free ? freeLeft(free) : 0;

  function confirmRemove() {
    Alert.alert(s.ownKey.removeTitle, s.ownKey.removeDescription, [
      { text: t.ui.cancel, style: "cancel" },
      { text: s.ownKey.removeKey, style: "destructive", onPress: () => change(removeCredential) },
    ]);
  }

  return (
      <Screen keyboard>
        <RoundButton icon="chevron-left" label={t.ui.back} />
        <T variant="display" style={{ marginTop: 18 }}>{t.mobile.me.modelUsage}</T>

        {/* 免费回答: 奶油黄大方块 */}
        {free && (
          <Tile color="butter" padding={20} style={{ marginTop: 18 }}>
            {!free.available ? (
              <Rich text={s.freeTurns.unavailable} style={{ fontSize: 14, lineHeight: 21, paddingRight: 60 }} />
            ) : (
              <>
                <TileStat label={m.today} value={left} unit={m.ofLimit(free.limit)} />
                <View style={{ marginTop: 12, height: 9, borderRadius: radius.pill, backgroundColor: alpha(ui.ink, 0.08) }}>
                  <View style={{ width: `${free.limit > 0 ? (left / free.limit) * 100 : 0}%`, height: 9, borderRadius: radius.pill, backgroundColor: ui.fill }} />
                </View>
                <View style={{ marginTop: 12, flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                  <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: alpha(ui.card, 0.7) }}>
                    <Text style={{ fontFamily: font.mono, fontSize: 11.5, color: ui.ink }}>{free.model}</Text>
                  </View>
                  <T variant="small" color={alpha(ui.ink, 0.55)} style={{ fontSize: 12 }}>
                    {s.freeTurns.resetsIn(hoursUntil(free.resets_at))}
                  </T>
                </View>
              </>
            )}
            <View style={{ position: "absolute", top: 14, right: 16, transform: [{ rotate: "10deg" }] }} pointerEvents="none">
              <Art name="folio_butter_happy" width={54} />
            </View>
          </Tile>
        )}

        {/* 本月用量: 两块并排 */}
        {usage && (
          <View style={{ marginTop: 12, flexDirection: "row", gap: 12 }}>
            {([["lilac", m.monthFree, usage.free], ["sky", m.monthOwn, usage.own_key]] as const).map(([color, label, data]) => (
              <Tile key={label} color={color} padding={16} style={{ flex: 1 }}>
                <TileStat size="md" label={label} value={data.answers} unit={m.times} note={m.tokens(formatCompact(data.input_tokens + data.output_tokens))} />
              </Tile>
            ))}
          </View>
        )}

        {/* 自己的模型 */}
        <T variant="section" style={{ marginTop: 30 }}>{s.sections.ownModel.title}</T>
        <T variant="small" style={{ marginTop: 4, fontSize: 13.5, lineHeight: 20 }}>{s.sections.ownModel.description}</T>

        {cred && llm && (
          <View style={{ ...listCard, marginTop: 14, padding: 14, gap: 12 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <ProviderMark provider={llm.providers.find((p) => p.id === cred.provider) ?? llm.providers[0]} index={Math.max(0, llm.providers.findIndex((p) => p.id === cred.provider))} size={40} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <T variant="body" style={{ fontFamily: font.medium }}>{llm.providers.find((p) => p.id === cred.provider)?.name ?? cred.provider}</T>
                <Text numberOfLines={1} style={{ fontFamily: font.mono, fontSize: 12, color: ui.graphite }}>
                  {cred.model} · {s.ownKey.keyEnding(cred.key_last4)}
                </Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel={s.ownKey.removeKey} onPress={confirmRemove} hitSlop={10}>
                <Feather name="trash-2" size={17} color={ui.graphite} />
              </Pressable>
            </View>
            <View style={{ height: 1, backgroundColor: ui.line }} />
            {/* 先用谁: 开 = 始终用我的 key, 关 = 先用免费回答 */}
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <View style={{ flex: 1 }}>
                <T variant="body" style={{ fontSize: 14.5 }}>{s.ownKey.preferences.own.label}</T>
                <T variant="small" style={{ marginTop: 2, fontSize: 12, lineHeight: 17 }}>
                  {llm.prefer_own_key ? s.ownKey.preferences.own.description : s.ownKey.preferences.free.description}
                </T>
              </View>
              <Switch on={llm.prefer_own_key} label={s.ownKey.preferences.own.label} onPress={() => change(() => setPreferOwnKey(!llm.prefer_own_key))} />
            </View>
          </View>
        )}
        {note && <T variant="small" color={ui.danger} style={{ marginTop: 10 }}>{note}</T>}
        {/* key: 存了新的 (updated_at 变了) 就重新挂载, 清空输入框 */}
        {llm && <CredentialForm key={cred?.updated_at ?? "none"} settings={llm} onSaved={setLlm} />}
      </Screen>
  );
}

/** 填写 / 更换 key: 选服务商 (一排胶囊) → 模型 (一排常用的点一下, 也可以手填) → 粘贴 key → 保存并验证 */
function CredentialForm({ settings, onSaved }: { settings: LlmSettings; onSaved: (s: LlmSettings) => void }) {
  const t = useT();
  const o = t.settings.ownKey;
  const m = t.mobile.model;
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
      setError(isApiError(e, ErrorCode.USER_LLM_REJECTED) ? o.keyRejected : errorText(e, t));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View>
      <T variant="small" color={ui.ink} style={{ marginTop: 22, marginBottom: 10, fontFamily: font.medium }}>{credential ? m.switchProvider : m.addProvider}</T>
      {/* 服务商: 一排自动换行的胶囊, 前面一个小色块字母; 选中 = 淡紫底 + 紫边 + 勾 */}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {providers.map((p, i) => {
          const on = p.id === providerId;
          return (
            <Pressable
              key={p.id}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              onPress={() => pickProvider(p.id)}
              style={({ pressed }) => ({
                flexDirection: "row",
                alignItems: "center",
                gap: 7,
                height: 40,
                paddingLeft: 8,
                paddingRight: 13,
                borderRadius: radius.pill,
                ...selectable(on),
                opacity: pressed ? 0.8 : 1,
              })}
            >
              <ProviderMark provider={p} index={i} />
              <Text style={{ fontSize: 13.5, fontFamily: on ? font.medium : font.regular, color: ui.ink }}>{p.name}</Text>
              {on && <Feather name="check" size={14} color={ui.brand} />}
            </Pressable>
          );
        })}
      </View>

      <View style={{ ...listCard, marginTop: 14, padding: 16 }}>
        <T variant="small" style={{ fontSize: 12 }}>{o.model}</T>
        <View style={{ marginTop: 8, flexDirection: "row", flexWrap: "wrap", gap: 7 }}>
          {provider.models.map((name) => {
            const on = model === name;
            return (
              <Pressable key={name} onPress={() => setModel(name)} style={{ paddingHorizontal: 11, paddingVertical: 7, borderRadius: radius.pill, backgroundColor: on ? ui.fill : ui.paper }}>
                <Text style={{ fontFamily: font.mono, fontSize: 12, color: on ? ui.onFill : ui.ink }}>{name}</Text>
              </Pressable>
            );
          })}
        </View>
        {/* 不在常用里的模型: 手填 */}
        <TextInput
          value={model}
          onChangeText={setModel}
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel={o.model}
          style={[INPUT, { marginTop: 10, fontFamily: font.mono, fontSize: 13.5 }]}
        />

        <T variant="small" style={{ marginTop: 16, fontSize: 12 }}>{o.apiKey}</T>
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
        <T variant="small" style={{ marginTop: 8, fontSize: 12, lineHeight: 18 }}>{o.keyHint}</T>

        {error && <T variant="small" color={ui.danger} style={{ marginTop: 10 }}>{error}</T>}
        <View style={{ marginTop: 16 }}>
          <Button label={busy ? o.verifying : o.save} busy={busy} disabled={busy || (!keepsKey && !key.trim())} height={50} onPress={save} />
        </View>
        <T variant="small" color={ui.brand} style={{ marginTop: 12, textAlign: "center", fontSize: 13 }} onPress={() => Linking.openURL(provider.key_url)}>
          {o.getKey}
        </T>
      </View>
    </View>
  );
}
