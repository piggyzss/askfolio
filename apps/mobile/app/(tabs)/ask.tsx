/**
 * 提问 (设计稿 apps/mobile/design/ask.png):
 *   页面头部: 知识库切换 (点了从底部弹出列表) → 「Ask」→ 灰色副标题, 右上角蓝色 Folio
 *   还没问: 「Try asking」+ 几个建议问题 (从文档里出的, 点了直接问)
 *   问了: 右边黑色提问气泡; 下面一张白卡装回答 (出处角标淡紫), 卡底列出处 (点了看原文, 那一段标亮);
 *         卡下面 Copy 和 Quiz me (就这一问开一轮练习, app/practice.tsx)
 *   底部: 白色胶囊输入框 + 紫色发送 (出字时变成停止)
 * 一次只显示当前这一问, 和网页一样: 不是聊天产品, 每次提问是独立的. 状态机在 features/ask/use-ask.ts.
 */

import type { AnswerSource, KnowledgeBase } from "@askfolio/core/api";
import { Feather } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { listSuggestions } from "@/api/client";
import { loadSetting, saveSetting } from "@/auth/storage";
import { useAsk } from "@/features/ask/use-ask";
import { useLibraries } from "@/features/libraries/use-libraries";
import { useT } from "@/i18n";
import { font, shadow, ui } from "@/theme";
import { Button } from "@/ui/button";
import { ART_COLORS, Cite, DocIcon, IndexCard, PageHeader } from "@/ui/paper";
import { EmptyState } from "@/ui/empty";
import { T } from "@/ui/text";

const LAST_KB = "ask-kb";

/** 回答正文: [n] 换成淡紫的出处角标 */
function AnswerText({ text }: { text: string }) {
  return (
    <Text style={{ fontSize: 15, lineHeight: 23, fontFamily: font.regular, color: ui.ink }}>
      {text.split(/(\[\d+\])/).map((part, i) => {
        const m = /^\[(\d+)\]$/.exec(part);
        return m ? <Cite key={i} n={Number(m[1])} /> : part;
      })}
    </Text>
  );
}

/** 回答里真正引用到的来源 (按编号), 一份文档的同一个编号只列一次 */
function citedSources(text: string, sources: AnswerSource[]) {
  const used = new Set([...text.matchAll(/\[(\d+)\]/g)].map((m) => Number(m[1])));
  return sources.filter((s) => used.has(s.n));
}

function KbPicker({ kbs, current, onPick }: { kbs: KnowledgeBase[]; current: KnowledgeBase | null; onPick: (kb: KnowledgeBase) => void }) {
  const t = useT().mobile.ask;
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  if (!current) return null;
  const color = ART_COLORS[Math.max(0, kbs.findIndex((k) => k.id === current.id)) % ART_COLORS.length];
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${t.pick}: ${current.name}`}
        onPress={() => setOpen(true)}
        style={{ alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 7, height: 32, paddingLeft: 9, paddingRight: 12, borderRadius: 999, backgroundColor: ui.card, borderWidth: 1, borderColor: ui.line }}
      >
        <DocIcon color={ui.art[color]} width={11} lines={false} />
        <T variant="small" color={ui.ink} numberOfLines={1} style={{ maxWidth: 210, fontFamily: font.medium }}>{current.name}</T>
        <Feather name="chevron-down" size={14} color={ui.graphite} />
      </Pressable>
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: "rgba(22,21,26,0.25)" }} onPress={() => setOpen(false)} />
        <View style={{ backgroundColor: ui.paper, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 22, paddingBottom: insets.bottom + 22 }}>
          <T variant="eyebrow">{t.pick}</T>
          <View style={{ marginTop: 12, gap: 8 }}>
            {kbs.map((kb, i) => {
              const c = ART_COLORS[i % ART_COLORS.length];
              const on = kb.id === current.id;
              return (
                <Pressable
                  key={kb.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  onPress={() => {
                    onPick(kb);
                    setOpen(false);
                  }}
                  style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 12, backgroundColor: ui.card, borderWidth: 1, borderColor: on ? ui.ink : ui.line }}
                >
                  <DocIcon color={ui.art[c]} width={20} lines={false} />
                  <T variant="body" numberOfLines={1} style={{ flex: 1 }}>{kb.name}</T>
                  {on && <Feather name="check" size={18} color={ui.ink} />}
                </Pressable>
              );
            })}
          </View>
        </View>
      </Modal>
    </>
  );
}

export default function Ask() {
  const t = useT();
  const a = t.mobile.ask;
  const insets = useSafeAreaInsets();
  const { items } = useLibraries();
  const kbs = items?.map((i) => i.kb) ?? [];
  const [kbId, setKbId] = useState<string | null>(null);
  // 没选过 (或者选过的被删了): 先给一个有文档的
  const kb = kbs.find((k) => k.id === kbId) ?? kbs.find((k) => k.document_count > 0) ?? kbs[0] ?? null;
  const { question, answer, sources, phase, note, ask, stop, reset } = useAsk(kb?.id ?? null);
  const [input, setInput] = useState("");
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);

  // 从别处带着问题过来 (做题页的「Ask about this」): 填进输入框, 用户可以改一改再发
  const { ask: prefill } = useLocalSearchParams<{ ask?: string }>();
  useEffect(() => {
    if (prefill) setInput(prefill);
  }, [prefill]);

  // 上次问的是哪个知识库: 记在本机, 下次打开还是它
  useEffect(() => {
    loadSetting(LAST_KB).then(setKbId).catch(() => null);
  }, []);
  function pick(next: KnowledgeBase) {
    setKbId(next.id);
    saveSetting(LAST_KB, next.id).catch(() => null);
  }

  useEffect(() => {
    if (!kb) return;
    setSuggestions([]);
    listSuggestions(kb.id)
      .then((list) => setSuggestions(list.map((s) => s.question).slice(0, 3)))
      .catch(() => null);
  }, [kb?.id]);

  // 回答失败: 把这一问放回输入框 (想改一改再问不用重打); 卡片里另有「重试」原样再问一次.
  // 只在输入框空着时放, 不覆盖用户在等待时已经开始打的下一问
  useEffect(() => {
    if (phase === "error" && question) setInput((current) => current || question);
  }, [phase, question]);

  const streaming = phase === "streaming";
  const empty = kb ? kb.document_count === 0 : false;
  const ideas = suggestions.length ? suggestions : t.ask.suggestions[0];

  function send(text: string) {
    const q = text.trim();
    if (!q || streaming || !kb || empty) return;
    setInput("");
    setCopied(false);
    ask(q);
  }

  const cited = citedSources(answer, sources);

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: ui.paper }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingTop: insets.top + 8, paddingHorizontal: 22, paddingBottom: 30 }}>
        <PageHeader
          title={a.title}
          greet={a.greet}
          folioColor={!items || (kb && !empty) ? "sky" : undefined}
          eyebrow={t.mobile.welcome.eyebrow}
          above={kb ? <KbPicker kbs={kbs} current={kb} onPick={pick} /> : undefined}
        />

        {items && kbs.length === 0 && (
          <EmptyState art="ask" title={t.mobile.empty.ask.title} body={t.mobile.empty.ask.body} action={t.mobile.home.createFirst} onAction={() => router.push("/new-library")} step={0} />
        )}

        {kb && empty && (
          <EmptyState
            art="upload"
            title={t.mobile.empty.askNoFiles.title}
            body={t.mobile.empty.askNoFiles.body}
            action={t.mobile.empty.upload}
            onAction={() => router.push({ pathname: "/kb/[id]", params: { id: kb.id } })}
            step={1}
           
          />
        )}

        {kb && !empty && !question && (
          <View style={{ marginTop: 34 }}>
            <T variant="eyebrow">{a.tryAsking}</T>
            <View style={{ marginTop: 12, gap: 8 }}>
              {ideas.map((idea) => (
                <Pressable
                  key={idea}
                  accessibilityRole="button"
                  onPress={() => send(idea)}
                  style={({ pressed }) => ({ alignSelf: "flex-start", maxWidth: "100%", paddingVertical: 10, paddingHorizontal: 14, borderRadius: 16, borderBottomLeftRadius: 4, backgroundColor: ui.card, borderWidth: 1, borderColor: ui.line, opacity: pressed ? 0.7 : 1 })}
                >
                  <T variant="body" style={{ fontSize: 14.5 }}>{idea}</T>
                </Pressable>
              ))}
            </View>
          </View>
        )}

        {question && (
          <>
            <View style={{ marginTop: 26, marginLeft: 48, alignSelf: "flex-end", backgroundColor: ui.ink, borderRadius: 20, borderBottomRightRadius: 6, paddingVertical: 12, paddingHorizontal: 16 }}>
              <T variant="body" color="#ffffff">{question}</T>
            </View>
            <IndexCard style={{ marginTop: 14 }}>
              {answer ? <AnswerText text={answer} /> : streaming ? <T variant="small">{t.ask.panel.thinking}…</T> : null}
              {note && <T variant="small" color={phase === "error" ? ui.danger : ui.graphite} style={{ marginTop: answer ? 10 : 0 }}>{note}</T>}
              {phase === "error" && question && (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => send(question)}
                  style={({ pressed }) => ({ marginTop: 12, alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 6, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: ui.line, backgroundColor: ui.paper, opacity: pressed ? 0.6 : 1 })}
                >
                  <Feather name="rotate-cw" size={13} color={ui.ink} />
                  <T variant="small" color={ui.ink} style={{ fontSize: 13.5 }}>{t.ask.panel.retry}</T>
                </Pressable>
              )}
              {!streaming && cited.length > 0 && (
                <View style={{ marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderStyle: "dashed", borderColor: ui.line, gap: 8 }}>
                  {cited.map((s) => (
                    <Pressable
                      key={s.n}
                      accessibilityRole="button"
                      accessibilityLabel={t.ask.citations.sourceLabel(s.n, s.filename)}
                      disabled={s.deleted}
                      onPress={() => router.push({ pathname: "/source", params: { doc: s.doc_id, from: String(s.char_start), to: String(s.char_end), n: String(s.n) } })}
                      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 8, opacity: pressed ? 0.6 : 1 })}
                    >
                      <DocIcon color={ui.art.lilac} width={14} lines={false} />
                      <Cite n={s.n} />
                      <T variant="small" numberOfLines={1} style={{ flex: 1 }}>{s.deleted ? t.ask.citations.deleted : s.filename}</T>
                      {!s.deleted && <Feather name="chevron-right" size={15} color={ui.off} />}
                    </Pressable>
                  ))}
                </View>
              )}
            </IndexCard>
            {phase === "done" && answer ? (
              <View style={{ marginTop: 12, flexDirection: "row", gap: 18, alignItems: "center", paddingHorizontal: 2 }}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => Clipboard.setStringAsync(answer).then(() => setCopied(true))}
                >
                  <T variant="small" style={{ fontSize: 13.5 }}>{copied ? a.copied : a.copy}</T>
                </Pressable>
                {!note && (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => kb && question && router.push({ pathname: "/practice", params: { kb: kb.id, level: "question", q: question, title: question } })}
                    style={{ flexDirection: "row", alignItems: "center", gap: 5 }}
                  >
                    <Feather name="star" size={13} color={ui.brand} />
                    <T variant="small" color={ui.brand} style={{ fontSize: 13.5, fontFamily: font.medium }}>{t.ask.panel.quizMe}</T>
                  </Pressable>
                )}
                <Pressable accessibilityRole="button" onPress={reset} style={{ marginLeft: "auto" }}>
                  <T variant="small" style={{ fontSize: 13.5 }}>{t.ask.panel.newQuestion}</T>
                </Pressable>
              </View>
            ) : null}
          </>
        )}
      </ScrollView>

      {kb && !empty && (
        <View style={{ paddingHorizontal: 16, paddingBottom: 12, paddingTop: 6 }}>
          <View style={{ flexDirection: "row", alignItems: "center", minHeight: 54, paddingLeft: 20, paddingRight: 6, borderRadius: 999, backgroundColor: ui.card, borderWidth: 1, borderColor: ui.line, boxShadow: shadow.float }}>
            <TextInput
              value={input}
              onChangeText={setInput}
              placeholder={a.placeholder(kb.name)}
              placeholderTextColor={ui.soft}
              accessibilityLabel={t.ask.composer.label}
              returnKeyType="send"
              onSubmitEditing={() => send(input)}
              style={{ flex: 1, fontSize: 15, fontFamily: font.regular, color: ui.ink, paddingVertical: 14 }}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={streaming ? t.ask.composer.stop : t.ask.composer.send}
              disabled={!streaming && !input.trim()}
              onPress={() => (streaming ? stop() : send(input))}
              style={{ width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: streaming ? ui.ink : input.trim() ? ui.brand : ui.track }}
            >
              {streaming ? <View style={{ width: 12, height: 12, borderRadius: 2, backgroundColor: "#fff" }} /> : <Feather name="arrow-up" size={19} color="#fff" />}
            </Pressable>
          </View>
        </View>
      )}
    </KeyboardAvoidingView>
  );
}
