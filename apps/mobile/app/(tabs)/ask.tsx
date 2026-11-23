/**
 * 提问 (对话气泡和网页的问答一样, 理由见 docs/product/design-log.md):
 *   纸色底 (四个标签页一样), 所以 Folio 的回答是白气泡
 *   头部: 统一的 TabHeader:「提问」+ 一行说明, 右边知识库胶囊 (三页共用的当前知识库, ui/library-picker.tsx)
 *   还没问: 「可以这样问」+ 几个建议问题 (从文档里出的, 点了直接问)
 *   问了: 你的问题靠右淡紫气泡; 回答是 Folio 小头像 + 白气泡 (按 Markdown 排版: 列表 / 加粗 / 出处角标, features/ask/markdown.ts), 气泡下面出处小胶囊 (点了看原文, 那一段标亮),
 *         再下面 复制 / 就这个考考我 (就这一问开一轮练习, app/practice.tsx) / 换个问题
 *   底部: 和网页一样的提问框 (圆角框 + 紫色发送; 出字时变成淡紫底的停止)
 * 一次只显示当前这一问, 和网页一样: 不是聊天产品, 每次提问是独立的. 状态机在 features/ask/use-ask.ts.
 */

import type { AnswerSource } from "@askfolio/core/api";
import { Feather } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAsk } from "@/features/ask/use-ask";
import { citedNumbers, type Inline, lines } from "@/features/ask/markdown";
import { useCurrentLibrary, useSuggestions } from "@/features/libraries/use-current";
import { useT } from "@/i18n";
import { font, ui, alpha, shadow } from "@/theme";
import { Chip, CiteMark, Mine, Say } from "@/ui/blocks";
import { EmptyState } from "@/ui/empty";
import { LibraryPicker } from "@/ui/library-picker";
import { TabHeader } from "@/ui/tab-header";
import { T } from "@/ui/text";

const ANSWER = { fontSize: 15, lineHeight: 26, fontFamily: font.regular, color: ui.ink } as const;

function Parts({ parts }: { parts: Inline[] }) {
  return parts.map((p, i) =>
    p.kind === "cite" ? (
      <CiteMark key={i} n={p.n} />
    ) : p.kind === "gap" ? (
      " "
    ) : p.kind === "bold" ? (
      <Text key={i} style={{ fontFamily: font.medium, color: ui.ink }}>{p.text}</Text>
    ) : p.kind === "code" ? (
      <Text key={i} style={{ fontFamily: font.mono, fontSize: 13.5, backgroundColor: alpha(ui.ink, 0.06) }}>{p.text}</Text>
    ) : (
      p.text
    ),
  );
}

/** 回答正文: 按 Markdown 排 (标题 / 列表 / 段落, 行内加粗和出处角标) */
function AnswerText({ text }: { text: string }) {
  return (
    <View>
      {lines(text).map((line, i) => {
        if (line.kind === "blank") return <View key={i} style={{ height: 8 }} />;
        if (line.kind === "heading")
          return (
            <Text key={i} style={{ ...ANSWER, fontSize: 16, fontFamily: font.medium, marginTop: i ? 4 : 0 }}>
              <Parts parts={line.parts} />
            </Text>
          );
        if (line.kind === "bullet" || line.kind === "ordered")
          return (
            <View key={i} style={{ flexDirection: "row", gap: 8, marginTop: 2 }}>
              <Text style={{ ...ANSWER, color: ui.graphite, minWidth: line.kind === "bullet" ? 10 : 18 }}>{line.kind === "bullet" ? "•" : line.marker}</Text>
              <Text style={{ ...ANSWER, flex: 1 }}>
                <Parts parts={line.parts} />
              </Text>
            </View>
          );
        return (
          <Text key={i} style={ANSWER}>
            <Parts parts={line.parts} />
          </Text>
        );
      })}
    </View>
  );
}

/** 回答里真正引用到的来源 (按编号), 一份文档的同一个编号只列一次 */
function citedSources(text: string, sources: AnswerSource[]) {
  const used = citedNumbers(text);
  return sources.filter((s) => used.has(s.n));
}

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
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingTop: insets.top + 12, paddingHorizontal: 20, paddingBottom: 30 }}>
        <TabHeader title={a.title} sub={a.greet.replace(/[。.]$/, "")} right={<LibraryPicker libraries={items ?? []} current={kb} />} />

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
            style={({ pressed }) => ({ marginTop: 24, flexDirection: "row", alignItems: "center", gap: 10, padding: 14, borderRadius: 16, backgroundColor: ui.card, opacity: pressed ? 0.7 : 1 })}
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
                  {!streaming && cited.length > 0 && (
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                      {cited.map((src) => (
                        <Pressable
                          key={src.n}
                          accessibilityRole="button"
                          accessibilityLabel={t.ask.citations.sourceLabel(src.n, src.filename)}
                          disabled={src.deleted}
                          onPress={() => router.push({ pathname: "/source", params: { doc: src.doc_id, from: String(src.char_start), to: String(src.char_end), n: String(src.n) } })}
                          style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 5, borderRadius: 999, borderWidth: 1, borderColor: ui.line, backgroundColor: ui.card, paddingHorizontal: 9, paddingVertical: 4, opacity: src.deleted ? 0.5 : pressed ? 0.6 : 1 })}
                        >
                          <Text style={{ fontSize: 11, fontFamily: font.mono, color: ui.brand }}>{src.n}</Text>
                          <Text numberOfLines={1} style={{ maxWidth: 180, fontSize: 11.5, fontFamily: font.mono, color: ui.graphite, textDecorationLine: src.deleted ? "line-through" : "none" }}>
                            {src.deleted ? t.ask.citations.deleted : src.filename}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  )}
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
                  style={({ pressed }) => ({ marginTop: 10, alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 6, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: ui.line, backgroundColor: ui.card, opacity: pressed ? 0.6 : 1 })}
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
        <View style={{ paddingHorizontal: 16, paddingBottom: 12, paddingTop: 6 }}>
          {/* 和网页的提问框一样: 圆角框 + 细边框 + 柔和投影, 紫色发送; 出字时变成淡紫底的停止 */}
          <View style={{ flexDirection: "row", alignItems: "center", minHeight: 54, paddingLeft: 16, paddingRight: 7, borderRadius: 16, backgroundColor: ui.card, borderWidth: 1, borderColor: ui.lineStrong, boxShadow: shadow.composer }}>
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
              style={{ width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: streaming ? alpha(ui.brand, 0.12) : input.trim() ? ui.brand : ui.track }}
            >
              {streaming ? <View style={{ width: 11, height: 11, borderRadius: 2, backgroundColor: ui.brand }} /> : <Feather name="arrow-up" size={18} color={ui.onFill} />}
            </Pressable>
          </View>
        </View>
      )}
    </KeyboardAvoidingView>
  );
}
