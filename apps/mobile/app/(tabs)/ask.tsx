/**
 * 提问 (对话气泡和网页的问答一样, 理由见 docs/product/design-log.md):
 *   纸色底 (四个标签页一样), 所以 Folio 的回答是白气泡
 *   头部: 统一的 TabHeader:「提问」+ 一行说明, 右边 时钟圆钮 (问答历史, features/ask/history.tsx) + 知识库胶囊 (三页共用的当前知识库, ui/library-picker.tsx)
 *   还没问: Folio 打个招呼 (一句话说能问什么), 下面「可以这样问」几张白色建议卡 (从文档里出的).
 *           点一张只是把问题填进输入框 (光标落进去, 可以改一改再发), 不直接提问
 *   问了: 你的问题靠右淡紫气泡; 回答是 Folio 小头像 + 「Folio」小字 + 带细边框的白气泡
 *         (按 Markdown 排版: 列表 / 加粗 / 出处角标, features/ask/markdown.ts), 气泡下面出处小胶囊 (点了看原文, 那一段标亮),
 *         再下面一排小胶囊: 复制 / 考考我 (就这一问开一轮练习, app/practice.tsx) / 换一个
 *   底部: 胶囊提问框 (两头圆 + 浮起来的投影), 上面一截渐隐 (回答滚到下面时不会被一刀切断);
 *         空着时发送键浅灰, 有字变紫; 出字时变成淡紫底的停止
 * 一次只显示当前这一问, 和网页一样: 不是聊天产品, 每次提问是独立的. 状态机在 features/ask/use-ask.ts.
 */

import { Feather } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, type TextInputInstance, View } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAsk } from "@/features/ask/use-ask";
import { ActionPill, AnswerText, citedSources, SourceChips } from "@/features/ask/answer";
import { HistorySheet } from "@/features/ask/history";
import { useCurrentLibrary, useSuggestions } from "@/features/libraries/use-current";
import { useT } from "@/i18n";
import { alpha, font, radius, shadow, ui, column } from "@/theme";
import { useSession } from "@/auth/session";
import { Mine, Say, tint } from "@/ui/blocks";
import { OnTile, onTile } from "@/ui/on-tile";
import { EmptyState } from "@/ui/empty";
import { LibraryPicker } from "@/ui/library-picker";
import { TabHeader } from "@/ui/tab-header";
import { T } from "@/ui/text";

// 提问框上面渐隐的高度; 建议卡左边小图块的颜色 (轮流)
const FADE = 24;
const IDEA_COLORS = ["butter", "sky", "mint"] as const;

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
  const inputRef = useRef<TextInputInstance>(null);
  const session = useSession();
  // 招呼里的名字: 只用真的名字 (昵称 / 第三方登录带来的); 手机号用户没有名字就不称呼
  const firstName = session.status === "signedIn" ? (session.user.name ?? null) : null;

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
          <View style={{ marginTop: 26 }}>
            <Say name="Folio">
              <Text style={{ fontSize: 15, lineHeight: 23, fontFamily: font.regular, color: ui.ink }}>{a.hello(firstName, kb.name)}</Text>
            </Say>
            <T variant="eyebrow" style={{ marginTop: 26, marginBottom: 10 }}>{a.tryAsking}</T>
            <View style={{ gap: 8 }}>
              {ideas.map((idea, i) => (
                <Pressable
                  key={idea}
                  accessibilityRole="button"
                  // 只填进输入框, 不直接问: 用户可以改一改再发
                  onPress={() => {
                    setInput(idea);
                    inputRef.current?.focus();
                  }}
                  style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 13, borderRadius: radius.lg, backgroundColor: ui.card, borderWidth: 1, borderColor: ui.line, opacity: pressed ? 0.7 : 1 })}
                >
                  <View style={{ width: 28, height: 28, borderRadius: radius.sm, backgroundColor: tint(IDEA_COLORS[i % IDEA_COLORS.length], 0.45), alignItems: "center", justifyContent: "center" }}>
                    <OnTile>
                      <Feather name="message-circle" size={13} color={onTile.ink} />
                    </OnTile>
                  </View>
                  <T variant="body" style={{ flex: 1, fontSize: 14, lineHeight: 20 }}>{idea}</T>
                  <Feather name="arrow-up-right" size={15} color={ui.soft} />
                </Pressable>
              ))}
            </View>
          </View>
        )}

        {question && (
          <View style={{ marginTop: 24, gap: 16 }}>
            <Mine>{question}</Mine>
            <Say
              name="Folio"
              footer={
                <View style={{ gap: 12 }}>
                  {!streaming && <SourceChips sources={cited} />}
                  {phase === "done" && answer ? (
                    <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
                      <ActionPill icon="copy" label={copied ? a.copied : a.copy} onPress={() => Clipboard.setStringAsync(answer).then(() => setCopied(true))} />
                      {!note && (
                        <ActionPill
                          icon="star"
                          label={a.quizMe}
                          brand
                          onPress={() => kb && question && router.push({ pathname: "/practice", params: { kb: kb.id, level: "question", q: question, title: question } })}
                        />
                      )}
                      <View style={{ marginLeft: "auto" }}>
                        <ActionPill icon="edit-3" label={a.newQuestion} onPress={reset} />
                      </View>
                    </View>
                  ) : null}
                </View>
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
        <View>
          {/* 上面一截渐隐: 回答滚到提问框后面时慢慢淡出, 不是一刀切断 */}
          <Svg width="100%" height={FADE} style={{ position: "absolute", top: -FADE, left: 0, right: 0 }} pointerEvents="none">
            <Defs>
              <LinearGradient id="askFade" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={ui.paper} stopOpacity={0} />
                <Stop offset="1" stopColor={ui.paper} stopOpacity={1} />
              </LinearGradient>
            </Defs>
            <Rect width="100%" height={FADE} fill="url(#askFade)" />
          </Svg>
          <View style={{ ...column, paddingHorizontal: 16, paddingBottom: 12, paddingTop: 4 }}>
            {/* 胶囊提问框: 两头圆 + 细边框 + 浮起来的投影, 紫色圆形发送; 出字时变成淡紫底的停止 */}
            <View style={{ flexDirection: "row", alignItems: "center", minHeight: 52, paddingLeft: 20, paddingRight: 6, borderRadius: radius.pill, backgroundColor: ui.card, borderWidth: 1, borderColor: ui.line, boxShadow: shadow.composer }}>
              <TextInput
                ref={inputRef}
                value={input}
                onChangeText={setInput}
                placeholder={a.placeholder(kb.name)}
                placeholderTextColor={ui.soft}
                accessibilityLabel={t.ask.composer.label}
                returnKeyType="send"
                onSubmitEditing={() => send(input)}
                style={{ flex: 1, minWidth: 0, fontSize: 15, fontFamily: font.regular, color: ui.ink, paddingVertical: 14 }}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={streaming ? t.ask.composer.stop : t.ask.composer.send}
                disabled={!streaming && !input.trim()}
                onPress={() => (streaming ? stop() : send(input))}
                style={{ width: 40, height: 40, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: streaming ? alpha(ui.brand, 0.12) : input.trim() ? ui.brand : ui.track }}
              >
                {streaming ? <View style={{ width: 11, height: 11, borderRadius: radius.xs, backgroundColor: ui.brand }} /> : <Feather name="arrow-up" size={18} color={input.trim() ? ui.onFill : ui.soft} />}
              </Pressable>
            </View>
          </View>
        </View>
      )}
    </KeyboardAvoidingView>
  );
}
