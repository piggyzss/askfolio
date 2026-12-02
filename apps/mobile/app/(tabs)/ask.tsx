/**
 * 提问 (对话气泡和网页的问答一样, 理由见 docs/product/design-log.md):
 *   纸色底 (四个标签页一样), 所以 Folio 的回答是白气泡
 *   提问框: 胶囊输入框 + 麦克风 (语音提问, 系统语音识别, 字填进框里能改) + 紫色发送
 *   头部: 统一的 TabHeader:「提问」+ 下面一行当前知识库 (点了切换, ui/library-picker.tsx), 右上角 问答历史 (features/ask/history.tsx) + 扫码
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
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, type TextInputInstance, View } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAsk } from "@/features/ask/use-ask";
import { useTypewriter } from "@/features/ask/use-typewriter";
import { keyboardTaps } from "@/ui/screen";
import { TypingDots } from "@/ui/typing-dots";
import { ActionPill, AnswerText, answerSources, SourceChips } from "@/features/ask/answer";
import { HistorySheet } from "@/features/ask/history";
import { suggestionGroup, suggestionGroups } from "@askfolio/core/ask";
import { libraryBlocker, summarizeDocuments } from "@askfolio/core/documents";
import { useCurrentLibrary, useProcessingPoll, useSuggestions } from "@/features/libraries/use-current";
import { useT } from "@/i18n";
import { border, column, font, iconSize, pressedOpacity, radius, shadow, space, typo, ui } from "@/theme";
import { useSession } from "@/auth/session";
import { Mine, Say, tint } from "@/ui/blocks";
import { OnTile, onTile } from "@/ui/on-tile";
import { EmptyState } from "@/ui/empty";
import { LibraryPicker } from "@/ui/library-picker";
import { EmptyLibraryPrompt } from "@/features/libraries/empty-prompt";
import { HeaderButton } from "@/ui/header-button";
import { Appear, Item, Reveal, Swap } from "@/ui/motion";
import { MicButton } from "@/ui/mic";
import { TabHeader } from "@/ui/tab-header";
import { T } from "@/ui/text";
import { StarSheet } from "@/features/stars/sheet";
import { useStars } from "@/features/stars/store";

// 提问框上面渐隐的高度; 建议卡左边小图块的颜色 (轮流)
const FADE = 24;
const IDEA_COLORS = ["butter", "sky", "mint"] as const;

/** 提问框和发送圆钮的高度: 两者一样高 (2026-11-29 作者在 40 / 42 / 44 / 48 里先选了 40, 真机上用着觉得矮, 同一天改成 48) */
const COMPOSER = 48;

export default function Ask() {
  const t = useT();
  const a = t.mobile.ask;
  const insets = useSafeAreaInsets();
  // 三页共用的当前知识库 (features/libraries/use-current.ts)
  const { items, current, step } = useCurrentLibrary();
  const kb = current?.kb ?? null;
  const { question, answer, sources, phase, note, ask, stop, reset, outOfStars, closeOutOfStars } = useAsk(kb?.id ?? null);
  // 星星 (features.stars 开着才有): 不够时「星星在休息」的抽屉 (快用完的提醒在右上角, features/stars/top-chip.tsx)
  const stars = useStars();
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
  const shown = useTypewriter(answer, phase !== "streaming");
  // 回答变长时跟着往下滚; 用户自己往上翻了就不跟 (翻回底部附近再跟)
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const follow = useRef(true);
  // 能不能提问看「有没有已就绪的文档」, 不看文档数: 有文档但都还在处理 / 都失败了, 也问不了.
  // 问不了时提问框照样在 (页面结构不变, 作者要求), 只是禁用: 变淡、不能输入、没有麦克风, 提示字说为什么
  const docs = current?.documents ?? [];
  const blocker = kb ? libraryBlocker(summarizeDocuments(docs)) : null; // 空的 / 处理中 / 都失败 (规则在 core, 和网页一样)
  const empty = blocker !== null;
  const processing = blocker === "indexing";
  // 还在处理时每 2 秒看一次, 好了提问框自己出来
  useProcessingPoll(kb?.id, docs);
  // 三个一组 (规则 @askfolio/core/ask, 和网页一样); 手机先只放第一组
  const ideas = suggestionGroup(suggestionGroups(suggestions, t.ask.suggestions), 0);

  function send(text: string) {
    const q = text.trim();
    if (!q || streaming || !kb || empty) return;
    setInput("");
    setCopied(false);
    follow.current = true;
    ask(q);
  }

  const cited = answerSources(answer, sources);

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: ui.paper }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView
        ref={scrollRef}
        {...keyboardTaps}
        scrollEventThrottle={100}
        onScrollBeginDrag={() => (follow.current = false)}
        onScroll={(e) => {
          const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
          if (contentSize.height - contentOffset.y - layoutMeasurement.height < 80) follow.current = true;
        }}
        onContentSizeChange={() => {
          if (streaming && follow.current) scrollRef.current?.scrollToEnd({ animated: false });
        }}
        contentContainerStyle={{ ...column, paddingTop: insets.top + space[3], paddingHorizontal: space[5], paddingBottom: space[8] }}>
        <TabHeader
          title={a.title}
          library={kb ? <LibraryPicker libraries={items ?? []} current={kb} /> : undefined}
          actions={kb && !empty ? <HeaderButton icon="history" label={t.ask.history.button} onPress={() => setHistoryOpen(true)} /> : undefined}
        />
        {kb && <HistorySheet kbId={kb.id} kbName={kb.name} open={historyOpen} onClose={() => setHistoryOpen(false)} />}

        {/* 上手阶段 (还没有任何文档) 才出引导, 见 @askfolio/core/documents 的 onboardingStep */}
        {step === 0 && (
          <EmptyState art="ask" title={t.mobile.empty.ask.title} body={t.mobile.empty.ask.body} action={t.mobile.home.createFirst} onAction={() => router.push("/new-library")} step={0} />
        )}
        {step === 1 && (
          <EmptyState art="upload" title={t.mobile.empty.askNoFiles.title} body={t.mobile.empty.askNoFiles.body} action={t.mobile.empty.upload} onAction={() => router.navigate("/library")} step={1} />
        )}

        {/* 这个知识库还没有能用的文档 (别的知识库有): 一份都没有 / 都失败了 → 和学习页同一条「去上传资料」; 还在处理 → 一句「好了就能提问」 (和学习页一样离头部 space[5]) */}
        <Reveal show={step === null && !!kb && empty && !processing} style={{ marginTop: space[5] }}>
          {kb && <EmptyLibraryPrompt kbId={kb.id} name={kb.name} />}
        </Reveal>
        <Reveal show={step === null && processing} style={{ marginTop: space[5] }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space[2] }}>
            <ActivityIndicator size="small" color={ui.soft} />
            <T variant="small">{a.processing}</T>
          </View>
        </Reveal>

        {/* 还没问: 招呼 + 建议卡. 切换知识库、问完点「新问题」回来时整块重新淡入 */}
        {kb && !empty && !question && (
          <Swap id={`hello-${kb.id}`} style={{ marginTop: space[6] }}>
            <Say name="Folio">
              <Text style={{ ...typo[15], fontFamily: font.regular, color: ui.ink }}>{a.hello(firstName, kb.name)}</Text>
            </Say>
            <T variant="eyebrow" style={{ marginTop: space[6], marginBottom: space[2] }}>{a.tryAsking}</T>
            <View style={{ gap: space[2] }}>
              {ideas.map((idea, i) => (
                <Item key={idea} index={i + 1}>
                <Pressable
                  accessibilityRole="button"
                  // 只填进输入框, 不直接问: 用户可以改一改再发
                  onPress={() => {
                    setInput(idea);
                    inputRef.current?.focus();
                  }}
                  style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: space[3], paddingHorizontal: space[3], paddingVertical: space[3], borderRadius: radius.lg, backgroundColor: ui.card, borderWidth: border.hair, borderColor: ui.line, opacity: pressed ? pressedOpacity : 1 })}
                >
                  <View style={{ width: 28, height: 28, borderRadius: radius.sm, backgroundColor: tint(IDEA_COLORS[i % IDEA_COLORS.length], 0.45), alignItems: "center", justifyContent: "center" }}>
                    <OnTile>
                      <Feather name="message-circle" size={iconSize[14]} color={onTile.ink} />
                    </OnTile>
                  </View>
                  <T variant="body" style={{ flex: 1, ...typo[15] }}>{idea}</T>
                  <Feather name="arrow-up-right" size={iconSize[16]} color={ui.soft} />
                </Pressable>
                </Item>
              ))}
            </View>
          </Swap>
        )}

        {/* 问了: 问题气泡先进来, 回答气泡紧跟着 (每次新问题重新播) */}
        {question && (
          <Swap id={`q-${question}`} style={{ marginTop: space[6], gap: space[4] }}>
            <Mine>{question}</Mine>
            <Appear delay={120}>
            <Say
              name="Folio"
              footer={
                <View style={{ gap: space[3] }}>
                  <Reveal show={!streaming && shown === answer}>
                    <SourceChips shown={cited} />
                  </Reveal>
                  <Reveal show={phase === "done" && !!answer}>
                    <View style={{ flexDirection: "row", gap: space[2], alignItems: "center" }}>
                      <ActionPill icon="copy" label={copied ? a.copied : a.copy} onPress={() => answer && Clipboard.setStringAsync(answer).then(() => setCopied(true))} />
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
                  </Reveal>
                </View>
              }
            >
              {/* 回答匀速打出来 (use-typewriter); 还没出字时:「正在想」+ 三个依次亮起的小点 */}
              {shown ? (
                <AnswerText text={shown} />
              ) : streaming ? (
                <View style={{ flexDirection: "row", alignItems: "flex-end", height: typo.reading.lineHeight }}>
                  <T variant="small">{t.ask.panel.thinking}</T>
                  <TypingDots />
                </View>
              ) : null}
              <Reveal show={!!note}>
                <T variant="small" color={phase === "error" ? ui.danger : ui.graphite} style={{ marginTop: answer ? space[2] : 0 }}>{note}</T>
              </Reveal>
              <Reveal show={phase === "error"}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => send(question)}
                  style={({ pressed }) => ({ marginTop: space[2], alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: space[1.5], paddingVertical: space[1.5], paddingHorizontal: space[3], borderRadius: radius.pill, borderWidth: border.hair, borderColor: ui.line, backgroundColor: ui.card, opacity: pressed ? pressedOpacity : 1 })}
                >
                  <Feather name="rotate-cw" size={iconSize[14]} color={ui.ink} />
                  <T variant="small" color={ui.ink} style={{ ...typo[13] }}>{t.ask.panel.retry}</T>
                </Pressable>
              </Reveal>
            </Say>
            </Appear>
          </Swap>
        )}
      </ScrollView>

      {kb && (
        <View pointerEvents={empty ? "none" : "auto"} style={{ opacity: empty ? 0.55 : 1 }}>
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
          <View style={{ ...column, paddingHorizontal: space[4], paddingBottom: space[3], paddingTop: space[1] }}>
            {/* 提问框 (2026-11-29 作者选的方案 C): 胶囊里只有输入和一个麦克风图标; 发送是胶囊右边独立的圆钮,
                没字时灰、有字时紫, 出字时变成停止 (紫底白方块); 胶囊和圆钮一样高 (COMPOSER 48, 够得上 44 的点击高度). 语音换中英文: 长按麦克风 (ui/mic.tsx 的 plain) */}
            <View style={{ flexDirection: "row", alignItems: "center", gap: space[2] }}>
              <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", minHeight: COMPOSER, paddingLeft: space[5], paddingRight: space[1], borderRadius: radius.pill, backgroundColor: ui.card, borderWidth: border.hair, borderColor: ui.line, boxShadow: shadow.composer }}>
                <TextInput
                  ref={inputRef}
                  value={input}
                  onChangeText={setInput}
                  editable={!empty}
                  placeholder={empty ? (processing ? a.processing : a.disabledPlaceholder) : a.placeholder(kb.name)}
                  placeholderTextColor={ui.soft}
                  accessibilityLabel={t.ask.composer.label}
                  returnKeyType="send"
                  onSubmitEditing={() => send(input)}
                  // 只给字号, 不给行高: iOS 的单行输入框一设 lineHeight, 字就往下偏, 不在正中;
                  // 高度撑满胶囊 (alignSelf stretch), iOS 自己把字垂直居中, 安卓靠 textAlignVertical
                  style={{ flex: 1, minWidth: 0, alignSelf: "stretch", fontSize: typo[15].fontSize, fontFamily: font.regular, color: ui.ink, paddingVertical: 0, textAlignVertical: "center", includeFontPadding: false }}
                />
                {/* 语音提问: 和「用自己的话讲」同一个麦克风 (ui/mic.tsx); 字填进提问框, 不自动发. 没有语音识别模块时不显示 */}
                {!streaming && !empty && <MicButton value={input} onChange={setInput} label={t.ask.composer.speak} prompt={kb.name} size={36} look="plain" />}
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={streaming ? t.ask.composer.stop : t.ask.composer.send}
                disabled={empty || (!streaming && !input.trim())}
                onPress={() => (streaming ? stop() : send(input))}
                hitSlop={4}
                style={({ pressed }) => ({ width: COMPOSER, height: COMPOSER, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: streaming || input.trim() ? ui.brand : ui.track, opacity: pressed ? pressedOpacity : 1 })}
              >
                {streaming ? (
                  <View style={{ width: 12, height: 12, borderRadius: radius.xs, backgroundColor: ui.onFill }} />
                ) : (
                  <Feather name="arrow-up" size={iconSize[20]} color={input.trim() ? ui.onFill : ui.soft} />
                )}
              </Pressable>
            </View>
          </View>
        </View>
      )}
      <StarSheet
        open={outOfStars}
        onClose={closeOutOfStars}
        balance={stars}
        onPacks={() => {
          closeOutOfStars();
          router.push("/packs");
        }}
      />
    </KeyboardAvoidingView>
  );
}
