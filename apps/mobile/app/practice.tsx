/**
 * 做题 (Day 18): 一轮 10 道题, 一次一道. 从学习首页的紫色题卡 (接着做 / 开始下一节)、书架上的文档、提问页的「Quiz me」进来,
 * 从底部滑上来, 左上角 × 随时离开 (状态在后端: 下次从首页「继续」接着做).
 *
 *   出题中   开一轮时后端当场出题, 要几秒: Folio + 「正在出题」
 *   做题     头部: × · 练的是什么 · 进度短条 + 第几题; 下面是这一题 (三种题型见 features/practice/steps.tsx)
 *   收获     这一轮弄清楚了什么 (绿勾), 哪里值得再看看 (橙色, 带原文)
 *
 * 和网页的 features/learn/components/round.tsx 同一套接口和规则:
 *   每交一次, 后端返回这一轮的新状态; 连点两下 (4090601) 时刷新到后端现在等的那一步.
 * 地址参数: round = 接着做哪一轮; 否则 kb + level (+ doc / section / q) 开新的一轮. title = 头部写的「练的是什么」.
 */

import type { LearnRound, LearnRoundCreate } from "@askfolio/core/api";
import { ErrorCode, errorMessage, isApiError } from "@askfolio/core/api";
import { modeOfKind } from "@askfolio/core/learn";
import { Feather } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Animated, Easing, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { answerRound, fixDictation, getLearnOverview, getRound, startRound } from "@/api/client";
import { Art } from "@/art/art";
import { CardStep, ChoiceStep, ExplainStep, type Send } from "@/features/practice/steps";
import { Mark, SourceQuote } from "@/features/practice/parts";
import { useT } from "@/i18n";
import { font, ui } from "@/theme";
import { Button } from "@/ui/button";
import { IndexCard } from "@/ui/paper";
import { T } from "@/ui/text";

type Params = {
  round?: string;
  kb?: string;
  level?: LearnRoundCreate["level"];
  doc?: string;
  section?: string;
  q?: string;
  title?: string;
};

export default function Practice() {
  const t = useT();
  const insets = useSafeAreaInsets();
  const p = useLocalSearchParams<Params>();
  const [round, setRound] = useState<LearnRound | null>(null);
  const [error, setError] = useState<{ message: string; retryable: boolean } | null>(null);
  // 第几次尝试: 出题失败点「再试一次」时加一, 下面的 effect 重新开一轮
  const [attempt, setAttempt] = useState(0);
  const started = useRef(-1);

  // 进来就开始: 接着做 = 读这一轮; 否则开一轮 (题型设置用这个知识库存着的那个, 和网页一样)
  useEffect(() => {
    if (started.current === attempt) return;
    started.current = attempt;
    (async () => {
      try {
        if (p.round) return setRound(await getRound(p.round));
        if (!p.kb) return;
        const preference = await getLearnOverview(p.kb).then((o) => o.preference).catch(() => "auto" as const);
        setRound(
          await startRound(p.kb, {
            level: p.level ?? "mixed",
            document_id: p.doc ?? null,
            section_id: p.section ?? null,
            question: p.q ?? null,
            preference: preference as LearnRoundCreate["preference"],
          }),
        );
      } catch (e) {
        // 网络断了也算能重试; 额度用完这类 (retryable=false) 重试也没用, 不给「再试一次」
        setError({ message: isApiError(e) ? errorMessage(e, t) : t.auth.errors.failed, retryable: isApiError(e) ? e.retryable : true });
      }
    })();
  }, [attempt, p.round, p.kb, p.level, p.doc, p.section, p.q, t]);

  const send: Send = async (answer, followUp = false) => {
    if (!round) return null;
    setError(null);
    try {
      return await answerRound(round.id, { index: round.index, follow_up: followUp, answer });
    } catch (e) {
      if (isApiError(e, ErrorCode.ROUND_ANSWER_CONFLICT)) {
        // 这一步已经交过了 (连点两下, 另一台设备): 刷新到后端现在等的那一步
        const fresh = await getRound(round.id).catch(() => null);
        if (fresh) setRound(fresh);
      }
      setError({ message: isApiError(e) ? errorMessage(e, t) : t.auth.errors.failed, retryable: true });
      return null;
    }
  };

  const title = p.title ?? "";
  const finished = round?.status === "finished";

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: ui.paper }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      {/* 头部: × · 练的是什么 · 进度 */}
      <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 18, paddingBottom: 10, flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.learn.round.end}
          onPress={() => router.back()}
          style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: ui.card, borderWidth: 1, borderColor: ui.line }}
        >
          <Feather name="x" size={19} color={ui.ink} />
        </Pressable>
        <T variant="body" numberOfLines={1} style={{ flex: 1, fontFamily: font.medium }}>{title}</T>
        {round && !finished ? <Progress done={round.index} total={round.total} /> : null}
      </View>

      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 22, paddingBottom: insets.bottom + 40 }}>
        {!round && !error && <Preparing scope={title} />}
        {!round && error && (
          <Failed
            message={error.message}
            onRetry={error.retryable ? () => {
              setError(null);
              setAttempt((n) => n + 1);
            } : undefined}
          />
        )}
        {round && !finished && <Step round={round} send={send} setRound={setRound} />}
        {round && finished && <Summary round={round} title={title} />}
        {round && error && <T variant="small" color={ui.danger} style={{ marginTop: 14 }}>{error.message}</T>}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** 这一题: 按题型换; key = 题目 id, 换题时输入和选项回到空的 (追问还是同一道题, 不换) */
function Step({ round, send, setRound }: { round: LearnRound; send: Send; setRound: (r: LearnRound) => void }) {
  const t = useT().learn;
  const q = round.question;
  if (!q) return null;
  const mode = modeOfKind[q.kind];
  const eyebrow = `${t.round.question(round.index + 1)} · ${t.modes[mode].label}`;
  const last = round.index === round.total - 1;
  // 看完批改去下一题 (做完了就是收获: status 变成 finished, 页面自己换)
  const advance = (next: LearnRound) => setRound(next);
  if (q.kind === "choice") return <ChoiceStep key={q.id} eyebrow={eyebrow} question={q} last={last} send={send} advance={advance} />;
  if (q.kind === "explain")
    return <ExplainStep key={q.id} eyebrow={eyebrow} question={q} last={last} send={send} advance={advance} followUp={round.follow_up} onFollowUp={setRound} index={round.index} polish={(text) => fixDictation(round.id, text)} />;
  return <CardStep key={q.id} eyebrow={eyebrow} question={q} send={send} advance={advance} />;
}

/** 进度: 短条 (做完的墨色, 当前这题品牌紫) + 2 / 10 */
function Progress({ done, total }: { done: number; total: number }) {
  const t = useT().learn.round;
  return (
    <View accessibilityLabel={t.progress(done + 1, total)} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <View style={{ flexDirection: "row", gap: 3 }}>
        {Array.from({ length: total }, (_, i) => (
          <View key={i} style={{ width: 8, height: 4, borderRadius: 2, backgroundColor: i < done ? ui.ink : i === done ? ui.brand : ui.track }} />
        ))}
      </View>
      <T variant="eyebrow" style={{ fontSize: 10.5 }}>{`${done + 1}/${total}`}</T>
    </View>
  );
}

/** 出题中: Folio 轻轻上下浮 + 一句「正在出题」 */
function Preparing({ scope }: { scope: string }) {
  const t = useT().learn.preparing;
  const bob = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const half = { duration: 1200, easing: Easing.inOut(Easing.sin), useNativeDriver: true };
    const loop = Animated.loop(Animated.sequence([Animated.timing(bob, { toValue: 1, ...half }), Animated.timing(bob, { toValue: 0, ...half })]));
    loop.start();
    return () => loop.stop();
  }, [bob]);
  return (
    <View style={{ minHeight: 480, alignItems: "center", justifyContent: "center", paddingHorizontal: 10 }}>
      <Animated.View style={{ transform: [{ translateY: bob.interpolate({ inputRange: [0, 1], outputRange: [0, -8] }) }] }}>
        <Art name="learn" width={150} />
      </Animated.View>
      <T variant="section" style={{ marginTop: 24, textAlign: "center" }}>{t.title}</T>
      <T variant="small" style={{ marginTop: 6, fontSize: 14, lineHeight: 20, textAlign: "center" }}>{t.text(scope)}</T>
    </View>
  );
}

/** 开不了这一轮 (出题失败, 额度用完...): 能重试的, 主按钮是「再试一次」, Done 退成下面的灰字 */
function Failed({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const t = useT();
  return (
    <View style={{ minHeight: 420, alignItems: "center", justifyContent: "center", paddingHorizontal: 10 }}>
      <Art name="emptyBox" width={130} />
      <T variant="body" style={{ marginTop: 20, textAlign: "center", lineHeight: 22 }}>{message}</T>
      <View style={{ marginTop: 18, alignItems: "center", gap: 6 }}>
        {onRetry ? (
          <>
            <Button label={t.learn.round.tryAgain} height={44} onPress={onRetry} />
            <Button variant="plain" label={t.learn.summary.done} height={40} onPress={() => router.back()} />
          </>
        ) : (
          <Button variant="outline" label={t.learn.summary.done} height={44} onPress={() => router.back()} />
        )}
      </View>
    </View>
  );
}

/** 一轮结束: 这一轮的收获. 不是成绩单: 弄清楚的 (绿勾), 值得再看的 (橙色, 带原文) */
function Summary({ round, title }: { round: LearnRound; title: string }) {
  const t = useT().learn;
  const s = round.summary ?? { right: 0, total: 0, understood: [], review: [], section_state: null };
  return (
    <View style={{ marginTop: 14 }}>
      <View style={{ alignItems: "center" }}>
        <Art name="learnWow" width={140} />
      </View>
      <T variant="eyebrow" style={{ marginTop: 18 }}>{t.summary.roundDone(title)}</T>
      <T variant="display" style={{ marginTop: 8, fontSize: 30, lineHeight: 34 }}>{t.summary.title}</T>

      <IndexCard style={{ marginTop: 20 }}>
        <View style={{ gap: 14 }}>
          {s.understood.map((takeaway, i) => (
            <View key={`u${i}`} style={{ flexDirection: "row", gap: 10 }}>
              <Mark right />
              <T variant="body" style={{ flex: 1 }}>{takeaway}</T>
            </View>
          ))}
          {s.review.map((item, i) => (
            <View key={`r${i}`} style={{ flexDirection: "row", gap: 10 }}>
              <Mark right={false} />
              <View style={{ flex: 1, gap: 8 }}>
                <T variant="body">
                  <T variant="body" color={ui.graphite}>{t.summary.worthAnotherLook}</T>
                  {item.takeaway}
                </T>
                {item.sources.slice(0, 1).map((src, j) => (
                  <SourceQuote key={j} index={j + 1} source={src} />
                ))}
              </View>
            </View>
          ))}
        </View>
      </IndexCard>

      <View style={{ marginTop: 22, flexDirection: "row" }}>
        <Button label={t.summary.done} height={46} onPress={() => router.back()} />
      </View>
    </View>
  );
}
