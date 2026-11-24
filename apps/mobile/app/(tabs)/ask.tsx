/**
 * 提问 (对话气泡和网页的问答一样, 理由见 docs/product/design-log.md):
 *   纸色底 (四个标签页一样), 所以 Folio 的回答是白气泡
 *   头部: 统一的 TabHeader:「提问」+ 一行说明, 右边 时钟圆钮 (问答历史, features/ask/history.tsx) + 知识库胶囊 (三页共用的当前知识库, ui/library-picker.tsx)
 *   还没问: 「可以这样问」+ 几个建议问题 (从文档里出的, 点了直接问)
 *   问了: 你的问题靠右淡紫气泡; 回答是 Folio 小头像 + 白气泡 (按 Markdown 排版: 列表 / 加粗 / 出处角标, features/ask/markdown.ts), 气泡下面出处小胶囊 (点了看原文, 那一段标亮),
 *         再下面 复制 / 就这个考考我 (就这一问开一轮练习, app/practice.tsx) / 换个问题
 *   底部: 和网页一样的提问框 (圆角框 + 紫色发送; 出字时变成淡紫底的停止)
 * 一次只显示当前这一问, 和网页一样: 不是聊天产品, 每次提问是独立的. 状态机在 features/ask/use-ask.ts.
 */

import { Feather } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAsk } from "@/features/ask/use-ask";
import { AnswerText, citedSources, SourceChips } from "@/features/ask/answer";
import { HistorySheet } from "@/features/ask/history";
import { useCurrentLibrary, useSuggestions } from "@/features/libraries/use-current";
import { useT } from "@/i18n";
import { alpha, font, radius, shadow, ui, column } from "@/theme";
import { Chip, Mine, Say } from "@/ui/blocks";
import { EmptyState } from "@/ui/empty";
import { LibraryPicker } from "@/ui/library-picker";
import { TabHeader } from "@/ui/tab-header";
import { T } from "@/ui/text";

export default function Ask() {
  const t = useT();
  const a = t.mobile.ask;
  const insets = useSafeAreaInsets();
  // 三页共用的当前知识库 (features/libraries/use-current.ts)
  const { items, current, step } = useCurrentLibrary();
  const kb = current?.kb ?? null;
  const { question, answer, sources, phase, note, ask, stop, reset } = useAsk(kb?.id ?? null);
  const [input, setInput] = useState("");
  const suggestions = useSuggestions(kb?.id);
  const [copied, setCopied] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);

  // 从别处带着问题过来 (做题页的「Ask about this」): 填进输入框, 用户可以改一改再发
  const { ask: prefill } = useLocalSearchParams<{ ask?: string }>();
  useEffect(() => {
    if (prefill) setInput(prefill);
  }, [prefill]);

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
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ ...column, paddingTop: insets.top + 12, paddingHorizontal: 20, paddingBottom: 30 }}>
        <TabHeader
          title={a.title}
          sub={a.greet.replace(/[。.]$/, "")}
          right={
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              {kb && !empty && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t.ask.history.button}
                  onPress={() => setHistoryOpen(true)}
                  style={({ pressed }) => ({ width: 38, height: 38, borderRadius: radius.pill, backgroundColor: ui.card, borderWidth: 1, borderColor: ui.line, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.7 : 1 })}
                >
                  <Feather name="clock" size={16} color={ui.ink} />
                </Pressable>
              )}
              <LibraryPicker libraries={items ?? []} current={kb} />
            </View>
          }
        />
        {kb && <HistorySheet kbId={kb.id} kbName={kb.name} open={historyOpen} onClose={() => setHistoryOpen(false)} />}

        {/* 上手阶段 (还没有任何文档) 才出引导, 见 features/onboarding.ts */}
        {step === 0 && (
          <EmptyState art="ask" title={t.mobile.empty.ask.title} body={t.mobile.empty.ask.body} action={t.mobile.home.createFirst} onAction={() => router.push("/new-library")} step={0} />
        )}
        {step === 1 && (
          <EmptyState art="upload" title={t.mobile.empty.askNoFiles.title} body={t.mobile.empty.askNoFiles.body} action={t.mobile.empty.upload} onAction={() => router.navigate("/library")} step={1} />
        )}

        {/* 有文档了, 只是选中的这个知识库是空的: 一行提示 + 去上传 (不放引导图) */}
        {step === null && kb && empty && (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push({ pathname: "/kb/[id]", params: { id: kb.id } })}
            style={({ pressed }) => ({ marginTop: 24, flexDirection: "row", alignItems: "center", gap: 10, padding: 14, borderRadius: radius.lg, backgroundColor: ui.card, opacity: pressed ? 0.7 : 1 })}
          >
            <Feather name="upload" size={16} color={ui.ink} />
            <T variant="small" color={ui.ink} style={{ flex: 1 }}>{t.mobile.empty.askNoFiles.body}</T>
            <Feather name="chevron-right" size={16} color={ui.graphite} />
          </Pressable>
        )}

        {kb && !empty && !question && (
          <View style={{ marginTop: 30 }}>
            <T variant="heading">{a.tryAsking}</T>
            <View style={{ marginTop: 12, flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {ideas.map((idea) => (
                <Chip key={idea} label={idea} bordered onPress={() => send(idea)} />
              ))}
            </View>
          </View>
        )}

        {question && (
          <View style={{ marginTop: 24, gap: 16 }}>
            <Mine>{question}</Mine>
            <Say
              footer={
                <>
                  {!streaming && <SourceChips sources={cited} />}
                  {phase === "done" && answer ? (
                    <View style={{ marginTop: 10, flexDirection: "row", gap: 16, alignItems: "center" }}>
                      <Pressable accessibilityRole="button" onPress={() => Clipboard.setStringAsync(answer).then(() => setCopied(true))}>
                        <T variant="small" style={{ fontSize: 13 }}>{copied ? a.copied : a.copy}</T>
                      </Pressable>
                      {!note && (
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => kb && question && router.push({ pathname: "/practice", params: { kb: kb.id, level: "question", q: question, title: question } })}
                          style={{ flexDirection: "row", alignItems: "center", gap: 4 }}
                        >
                          <Feather name="star" size={12} color={ui.brand} />
                          <T variant="small" color={ui.brand} style={{ fontSize: 13 }}>{t.ask.panel.quizMe}</T>
                        </Pressable>
                      )}
                      <Pressable accessibilityRole="button" onPress={reset} style={{ marginLeft: "auto" }}>
                        <T variant="small" style={{ fontSize: 13 }}>{t.ask.panel.newQuestion}</T>
                      </Pressable>
                    </View>
                  ) : null}
                </>
              }
            >
              {answer ? <AnswerText text={answer} /> : streaming ? <T variant="small" style={{ lineHeight: 26 }}>{t.ask.panel.thinking}…</T> : null}
              {note && <T variant="small" color={phase === "error" ? ui.danger : ui.graphite} style={{ marginTop: answer ? 8 : 0 }}>{note}</T>}
              {phase === "error" && question && (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => send(question)}
                  style={({ pressed }) => ({ marginTop: 10, alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 6, paddingHorizontal: 12, borderRadius: radius.pill, borderWidth: 1, borderColor: ui.line, backgroundColor: ui.card, opacity: pressed ? 0.6 : 1 })}
                >
                  <Feather name="rotate-cw" size={13} color={ui.ink} />
                  <T variant="small" color={ui.ink} style={{ fontSize: 13.5 }}>{t.ask.panel.retry}</T>
                </Pressable>
              )}
            </Say>
          </View>
        )}
      </ScrollView>

      {kb && !empty && (
        <View style={{ ...column, paddingHorizontal: 16, paddingBottom: 12, paddingTop: 6 }}>
          {/* 和网页的提问框一样: 圆角框 + 细边框 + 柔和投影, 紫色发送; 出字时变成淡紫底的停止 */}
          <View style={{ flexDirection: "row", alignItems: "center", minHeight: 54, paddingLeft: 16, paddingRight: 7, borderRadius: radius.lg, backgroundColor: ui.card, borderWidth: 1, borderColor: ui.lineStrong, boxShadow: shadow.composer }}>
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
              style={{ width: 38, height: 38, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: streaming ? alpha(ui.brand, 0.12) : input.trim() ? ui.brand : ui.track }}
            >
              {streaming ? <View style={{ width: 11, height: 11, borderRadius: radius.xs, backgroundColor: ui.brand }} /> : <Feather name="arrow-up" size={18} color={ui.onFill} />}
            </Pressable>
          </View>
        </View>
      )}
    </KeyboardAvoidingView>
  );
}
