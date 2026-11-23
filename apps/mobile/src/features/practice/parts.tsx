/**
 * 做题页共用的零件 (和网页 features/learn/components 的 step-parts / parts 同一套含义).
 *   QuestionCard  紫色大题卡 (网页闪卡正面的薰衣草紫), 上面一行小字: 第几题 · 出处; 右下角一个很淡的大问号
 *   CitedText     讲解里的 [1] 换成品牌色的出处角标 (和网页回答一样)
 *   SourceQuote   原文引用 (和网页 Learn 一样): 左边一条品牌紫, 被引用的那句高亮; 点了看原文 (那一段标亮)
 *   Explanation   批改是一段对话: 你的回答 (右边淡紫气泡) → Folio 点评 (左边浅灰气泡, 带出处) → 「去问一问」和「下一题」
 */

import type { LearnFeedback, LearnSource } from "@askfolio/core/api";
import { splitCitations } from "@askfolio/core/citations";
import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import { type ReactNode, useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Art } from "@/art/art";
import { useT } from "@/i18n";
import { alpha, font, radius, ui } from "@/theme";
import { CiteMark, Mine, ResultMark, Say, Sparkle } from "@/ui/blocks";
import { Button } from "@/ui/button";
import { T } from "@/ui/text";

export function QuestionCard({ eyebrow, children, minHeight = 190 }: { eyebrow: string; children: ReactNode; minHeight?: number }) {
  return (
    <View style={{ marginTop: 16, minHeight, borderRadius: radius.xl, backgroundColor: ui.flashcard, padding: 22, overflow: "hidden" }}>
      <Text aria-hidden style={{ position: "absolute", right: -6, bottom: -72, fontSize: 210, lineHeight: 230, color: ui.onFill, opacity: 0.1, fontFamily: font.medium }}>?</Text>
      <View style={{ position: "absolute", top: 20, right: 22 }}>
        <Sparkle color="butter" size={15} />
      </View>
      <T variant="eyebrow" color={alpha(ui.onFill, 0.75)} numberOfLines={1} style={{ textTransform: "none", letterSpacing: 0.3, paddingRight: 24 }}>{eyebrow}</T>
      <View style={{ marginTop: 12 }}>{children}</View>
    </View>
  );
}

export function PromptText({ children }: { children: string }) {
  return <T variant="title" color={ui.onFill} style={{ fontSize: 21, lineHeight: 29, letterSpacing: -0.2 }}>{children}</T>;
}

export function CitedText({ text, color = ui.ink, size = 15 }: { text: string; color?: string; size?: number }) {
  return (
    <Text style={{ fontSize: size, lineHeight: size * 1.7, fontFamily: font.regular, color }}>
      {splitCitations(text).map((p, i) => ("cite" in p ? <CiteMark key={i} n={p.cite} /> : p.text))}
    </Text>
  );
}

export function SourceQuote({ index, source }: { index: number; source: LearnSource }) {
  const canOpen = source.doc_id && source.char_start != null && source.char_end != null;
  return (
    <Pressable
      accessibilityRole={canOpen ? "button" : undefined}
      disabled={!canOpen}
      onPress={() =>
        router.push({
          pathname: "/source",
          params: { doc: source.doc_id!, from: String(source.char_start), to: String(source.char_end), n: String(index) },
        })
      }
      style={({ pressed }) => ({ borderLeftWidth: 2, borderLeftColor: ui.brand, borderTopRightRadius: radius.sm, borderBottomRightRadius: radius.sm, backgroundColor: pressed ? ui.brandWashStrong : ui.paper, paddingHorizontal: 14, paddingVertical: 11 })}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
        <View style={{ minWidth: 16, height: 16, borderRadius: radius.pill, backgroundColor: alpha(ui.brand, 0.1), alignItems: "center", justifyContent: "center" }}>
          <Text style={{ fontSize: 9.5, fontFamily: font.mono, color: ui.brand }}>{index}</Text>
        </View>
        <Feather name="file-text" size={13} color={ui.graphite} />
        <T variant="small" numberOfLines={1} style={{ flex: 1, color: ui.ink, fontFamily: font.medium }}>{source.name}</T>
      </View>
      <Text style={{ marginTop: 6, fontSize: 13, lineHeight: 20, fontFamily: font.regular, color: ui.graphite }}>
        {source.before}
        <Text style={{ color: ui.ink, backgroundColor: alpha(ui.brand, 0.15) }}>{source.highlight}</Text>
        {source.after}
      </Text>
    </Pressable>
  );
}

/** 批改之后: 讲解 + 原文 + 底部按钮. askAbout: 带着这一题的要点去提问页 */
export function Explanation({
  right,
  lead,
  feedback,
  last,
  onNext,
  answer,
}: {
  right: boolean;
  lead: string;
  feedback: Pick<LearnFeedback, "explanation" | "sources" | "takeaway">;
  last: boolean;
  onNext: () => void;
  /** 你的回答 (右边的淡紫气泡); 跳过 / 闪卡时没有 */
  answer?: string;
}) {
  const t = useT().learn;
  return (
    <View style={{ marginTop: 20, gap: 16 }}>
      {answer ? <Mine>{answer}</Mine> : null}
      <Say
        on="card"
        footer={
          feedback.sources.length ? (
            <View style={{ gap: 8 }}>
              {feedback.sources.map((src, i) => (
                <SourceQuote key={src.name + i} index={i + 1} source={src} />
              ))}
            </View>
          ) : undefined
        }
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 2 }}>
          <ResultMark right={right} />
          <T variant="body" style={{ fontFamily: font.medium }}>{lead}</T>
        </View>
        <CitedText text={feedback.explanation} />
      </Say>
      <Footer>
        <Button
          variant="plain"
          label={t.round.askAbout}
          height={40}
          onPress={() => router.navigate({ pathname: "/ask", params: { ask: t.ask.explainMore(feedback.takeaway) } })}
        />
        <Button label={last ? t.round.seeSummary : t.round.nextQuestion} height={48} icon={<Feather name="arrow-right" size={16} color={ui.onFill} />} onPress={onNext} />
      </Footer>
    </View>
  );
}

export function Footer({ children }: { children: ReactNode }) {
  return <View style={{ marginTop: 18, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 }}>{children}</View>;
}

/**
 * 批改比平时慢: 交了以后过了 SLOW_MS 还没结果, 在下面出一条淡紫小条 (Folio + 一句「再等几秒」).
 * 平时批改 2 秒左右 (见 docs/ideas/product/learning-report.md 量到的数字), 正常情况看不到它;
 * 只是让等得久的人知道「还在弄, 没卡死」. 最长等多久由后端的总时限管 (超时会报「模型这会儿忙」).
 */
const SLOW_MS = 5000;

export function SlowHint({ active }: { active: boolean }) {
  const t = useT().learn.explain;
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    setSlow(false);
    if (!active) return;
    const timer = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(timer);
  }, [active]);
  if (!active || !slow) return null;
  return (
    <View
      accessibilityLiveRegion="polite"
      style={{ marginTop: 14, flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10, paddingHorizontal: 12, borderRadius: radius.md, backgroundColor: ui.brandWashStrong }}
    >
      <Art name="folio_lilac_calm" width={30} />
      <T variant="small" color={ui.ink} style={{ flex: 1, fontSize: 13.5, lineHeight: 19 }}>{t.slow}</T>
    </View>
  );
}
