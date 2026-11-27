/**
 * 记忆: Folio 记得的事 (后端 memory 模块). 从「我的」→ Preferences 最下面一张卡片点进来.
 * 和网页设置页的「What Folio remembers」(apps/web/src/features/settings/components/memories.tsx) 同一套接口、同一套文案 (settings.memory):
 *   总开关       白卡片: 开 / 关 (关了不再记、也不再用; 已有的保留) + 上次整理的时间 + 「现在整理」
 *   按类别列出   目标和背景 / 学习习惯 / 总是出错的地方, 每类一张白卡; 每条下面一行属于哪个知识库;
 *                右边「改」(就地变成输入框) 和「忘掉」(先确认)
 *   全部忘掉     最下面一个红字按钮, 先确认
 * 记忆必须让用户看得见、改得了: 这是自动记忆的前提.
 */

import type { components } from "@askfolio/core/api";
import { formatRelative } from "@askfolio/core/format";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import {
  consolidateMemories,
  editMemory,
  forgetAllMemories,
  forgetMemory,
  getMemorySettings,
  listMemories,
  setMemoryEnabled,
} from "@/api/client";
import { errorText } from "@/api/error-text";
import { useLoad } from "@/api/use-load";
import { useLibraryData } from "@/features/libraries/store";
import { useLocale, useT } from "@/i18n";
import { font, pressedOpacity, space, typo, ui } from "@/theme";
import { listCard } from "@/ui/blocks";
import { Button } from "@/ui/button";
import { ConfirmSheet } from "@/ui/confirm-sheet";
import { Divider } from "@/ui/divider";
import { Field } from "@/ui/field";
import { LoadState } from "@/ui/load-state";
import { RoundButton } from "@/ui/round-button";
import { Screen } from "@/ui/screen";
import { Segmented } from "@/ui/segmented";
import { SettingCard, SettingItem } from "@/ui/setting-card";
import { T } from "@/ui/text";

type Memory = components["schemas"]["Memory"];
const KINDS = ["goal", "preference", "weak_point"] as const;

export default function MemoryPage() {
  const t = useT();
  const m = t.settings.memory;
  const locale = useLocale();
  // 每次切回这一页都重新取 (网页上可能改过)
  const listLoad = useLoad(listMemories, [], { onFocus: true });
  const settingsLoad = useLoad(getMemorySettings, [], { onFocus: true });
  const memories = listLoad.data ?? null;
  const settings = settingsLoad.data ?? null;
  const kbNames = Object.fromEntries((useLibraryData().items ?? []).map((x) => [x.kb.id, x.kb.name]));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [forgetting, setForgetting] = useState<Memory | "all" | null>(null);
  const [forgetBusy, setForgetBusy] = useState(false);

  async function run(step: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await step();
    } catch (e) {
      setError(errorText(e, t));
    } finally {
      setBusy(false);
    }
  }

  const toggle = (enabled: boolean) => run(async () => settingsLoad.set(await setMemoryEnabled(enabled)));
  const update = () =>
    run(async () => {
      listLoad.set(await consolidateMemories());
      settingsLoad.set(await getMemorySettings());
    });

  async function confirmForget() {
    if (!forgetting) return;
    setForgetBusy(true);
    try {
      if (forgetting === "all") await forgetAllMemories();
      else await forgetMemory(forgetting.id);
      listLoad.set(forgetting === "all" ? [] : (memories ?? []).filter((x) => x.id !== forgetting.id));
      setForgetting(null);
    } catch (e) {
      setError(errorText(e, t));
      setForgetting(null);
    } finally {
      setForgetBusy(false);
    }
  }

  const on = settings?.enabled !== false;
  return (
    <Screen
      onRefresh={() => {
        void listLoad.reload();
        void settingsLoad.reload();
      }}
    >
      <RoundButton icon="chevron-left" label={t.ui.back} />
      <T variant="display" style={{ marginTop: space[4] }}>{t.settings.sections.memory.title}</T>
      <T variant="small" style={{ marginTop: space[1.5] }}>{t.settings.sections.memory.description}</T>
      {(!memories || !settings) && (
        <LoadState
          failed={listLoad.failed || settingsLoad.failed}
          onRetry={() => {
            void listLoad.reload();
            void settingsLoad.reload();
          }}
        />
      )}

      {memories && settings && (
        <>
          <SettingCard style={{ marginTop: space[5] }}>
            <SettingItem
              first
              title={m.switchLabel}
              description={settings.last_consolidated_at ? m.lastUpdated(formatRelative(settings.last_consolidated_at, locale)) : m.neverUpdated}
              note={on ? undefined : m.offNote}
            >
              <Segmented
                fill
                label={m.switchLabel}
                options={[
                  { key: "on", label: m.on },
                  { key: "off", label: m.off },
                ]}
                value={on ? "on" : "off"}
                onChange={(v) => void toggle(v === "on")}
              />
            </SettingItem>
            {on && (
              <View style={{ marginTop: space[3] }}>
                <Button variant="outline" height={40} label={busy ? m.updating : m.updateNow} busy={busy} onPress={() => void update()} />
              </View>
            )}
          </SettingCard>

          {error && <T variant="small" color={ui.danger} style={{ marginTop: space[3], textAlign: "center" }}>{error}</T>}

          {memories.length === 0 ? (
            <T variant="small" style={{ marginTop: space[6], textAlign: "center" }}>{m.empty}</T>
          ) : (
            KINDS.map((kind) => {
              const items = memories.filter((x) => x.kind === kind);
              if (items.length === 0) return null;
              return (
                <View key={kind}>
                  <T variant="section" style={{ marginTop: space[8] }}>{m.kinds[kind]}</T>
                  <View style={{ ...listCard, marginTop: space[3] }}>
                    {items.map((item, i) => (
                      <View key={item.id}>
                        {i > 0 && <Divider inset={space[4]} />}
                        <MemoryRow
                          memory={item}
                          kbName={item.kb_id ? kbNames[item.kb_id] : m.everywhere}
                          onSaved={(text) => listLoad.set(memories.map((x) => (x.id === item.id ? { ...x, text } : x)))}
                          onForget={() => setForgetting(item)}
                        />
                      </View>
                    ))}
                  </View>
                </View>
              );
            })
          )}

          {memories.length > 0 && (
            <View style={{ marginTop: space[8], alignItems: "center" }}>
              <Button variant="plain" color={ui.remove} label={m.forgetAll} onPress={() => setForgetting("all")} />
            </View>
          )}
        </>
      )}
      <View style={{ height: space[8] }} />

      <ConfirmSheet
        open={forgetting !== null}
        onClose={() => setForgetting(null)}
        title={forgetting === "all" ? m.forgetAllTitle : m.forgetTitle}
        body={forgetting === "all" ? m.forgetAllBody : `“${forgetting?.text ?? ""}” ${m.forgetBody}`}
        confirm={forgetting === "all" ? m.forgetAll : m.forget}
        keep={m.cancel}
        busy={forgetBusy}
        onConfirm={() => void confirmForget()}
      />
    </Screen>
  );
}

/** 一条记忆: 文字 + 属于哪个知识库; 右边「改」「忘掉」. 改的时候就地变成输入框 + 保存 / 取消 */
function MemoryRow({ memory, kbName, onSaved, onForget }: { memory: Memory; kbName?: string; onSaved: (text: string) => void; onForget: () => void }) {
  const t = useT();
  const m = t.settings.memory;
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(memory.text);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    const next = text.trim();
    if (!next) return;
    setSaving(true);
    setError(null);
    try {
      await editMemory(memory.id, next);
      onSaved(next);
      setEditing(false);
    } catch (e) {
      setError(errorText(e, t));
    } finally {
      setSaving(false);
    }
  }

  const action = (label: string, onPress: () => void, color: string) => (
    <Pressable accessibilityRole="button" hitSlop={8} onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? pressedOpacity : 1 })}>
      <Text style={{ ...typo[13], fontFamily: font.medium, color }}>{label}</Text>
    </Pressable>
  );

  return (
    <View style={{ padding: space[4] }}>
      {editing ? (
        <View style={{ gap: space[2] }}>
          <Field value={text} onChangeText={setText} maxLength={200} autoFocus accessibilityLabel={m.edit} multiline />
          <View style={{ flexDirection: "row", gap: space[2] }}>
            <Button height={40} label={m.save} busy={saving} disabled={!text.trim()} onPress={() => void save()} />
            <Button height={40} variant="plain" label={m.cancel} onPress={() => { setText(memory.text); setEditing(false); }} />
          </View>
        </View>
      ) : (
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: space[3] }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <T variant="body">{memory.text}</T>
            {kbName ? <Text style={{ marginTop: space[0.5], fontFamily: font.mono, ...typo[11], color: ui.graphite }}>{kbName}</Text> : null}
          </View>
          <View style={{ flexDirection: "row", gap: space[3], paddingTop: space[0.5] }}>
            {action(m.edit, () => setEditing(true), ui.brand)}
            {action(m.forget, onForget, ui.remove)}
          </View>
        </View>
      )}
      {error && <T variant="small" color={ui.danger} style={{ marginTop: space[1.5] }}>{error}</T>}
    </View>
  );
}
