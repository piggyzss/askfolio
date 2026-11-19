/**
 * 做题页共用的零件 (和网页 features/learn/components 的 step-parts / parts 同一套含义, 手机端的样子):
 *   QuestionCard  题目放在首页那叠紫色题卡上 (后面露出两张浅紫的), 上面一行等宽小字: 第几题 · 出处
 *   CitedText     讲解里的 [1] 换成淡紫的出处角标
 *   SourceQuote   原文引用: 前后文灰色, 被引用的那句墨色加淡紫底; 点了看原文 (那一段标亮)
 *   Mark          对 / 漏了 的小圆标 (绿勾 / 橙色感叹)
 *   Explanation   批改: 一句开头 + 讲解 + 原文 + 底部「去问一问」和「下一题」
 */

import type { LearnFeedback, LearnSource } from "@askfolio/core/api";
import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import { type ReactNode, useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Art } from "@/art/art";
import { useT } from "@/i18n";
import { font, shadow, ui } from "@/theme";
import { Button } from "@/ui/button";
import { Cite } from "@/ui/paper";
import { T } from "@/ui/text";

export function QuestionCard({ eyebrow, children, minHeight = 150 }: { eyebrow: string; children: ReactNode; minHeight?: number }) {
  return (
    <View style={{ marginTop: 26 }}>
      <View style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, borderRadius: 22, backgroundColor: ui.deck.back, transform: [{ translateY: -20 }, { rotate: "3.5deg" }, { scale: 0.92 }] }} />
      <View style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, borderRadius: 22, backgroundColor: ui.deck.middle, transform: [{ translateY: -10 }, { rotate: "-2.5deg" }, { scale: 0.96 }] }} />
      <View style={{ minHeight, borderRadius: 22, backgroundColor: ui.deck.front, padding: 20, paddingBottom: 22, boxShadow: shadow.deck }}>
        <T variant="eyebrow" color="rgba(255,255,255,0.72)" numberOfLines={1}>{eyebrow}</T>
        <View style={{ marginTop: 10 }}>{children}</View>
      </View>
    </View>
  );
}

export function PromptText({ children }: { children: string }) {
  return <T variant="title" color="#ffffff" style={{ fontSize: 20, lineHeight: 27 }}>{children}</T>;
}

export function CitedText({ text, color = ui.ink, size = 15 }: { text: string; color?: string; size?: number }) {
  return (
    <Text style={{ fontSize: size, lineHeight: size * 1.5, fontFamily: font.regular, color }}>
      {text.split(/(\[\d+\])/).map((part, i) => {
        const m = /^\[(\d+)\]$/.exec(part);
        return m ? <Cite key={i} n={Number(m[1])} /> : part;
      })}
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
      style={({ pressed }) => ({ padding: 12, borderRadius: 12, backgroundColor: ui.card, borderWidth: 1, borderColor: ui.line, opacity: pressed ? 0.7 : 1 })}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Cite n={index} />
        <T variant="small" numberOfLines={1} style={{ flex: 1, fontSize: 12 }}>{source.name}</T>
        {canOpen ? <Feather name="chevron-right" size={14} color={ui.off} /> : null}
      </View>
      <Text style={{ marginTop: 6, fontSize: 13.5, lineHeight: 20, fontFamily: font.regular, color: ui.graphite }}>
        {source.before}
        <Text style={{ color: ui.ink, backgroundColor: ui.cite.bg }}>{source.highlight}</Text>
        {source.after}
      </Text>
    </Pressable>
  );
}

export function Mark({ right }: { right: boolean }) {
  return (
    <View style={{ width: 22, height: 22, borderRadius: 11, marginTop: 1, alignItems: "center", justifyContent: "center", backgroundColor: right ? ui.ok : ui.state.review }}>
      <Feather name={right ? "check" : "alert-circle"} size={13} color="#fff" />
    </View>
  );
}

/** 批改之后: 讲解 + 原文 + 底部按钮. askAbout: 带着这一题的要点去提问页 */
export function Explanation({
  right,
  lead,
  feedback,
  last,
  onNext,
}: {
  right: boolean;
  lead: string;
  feedback: Pick<LearnFeedback, "explanation" | "sources" | "takeaway">;
  last: boolean;
  onNext: () => void;
}) {
  const t = useT().learn;
  return (
    <View style={{ marginTop: 18 }}>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Mark right={right} />
        <View style={{ flex: 1 }}>
          <T variant="body" style={{ fontFamily: font.medium }}>{lead}</T>
          <View style={{ marginTop: 4 }}>
            <CitedText text={feedback.explanation} />
          </View>
        </View>
      </View>
      <View style={{ marginTop: 14, gap: 8 }}>
        {feedback.sources.map((s, i) => (
          <SourceQuote key={s.name + i} index={i + 1} source={s} />
        ))}
      </View>
      <Footer>
        <Button
          variant="plain"
          label={t.round.askAbout}
          height={40}
          onPress={() => router.navigate({ pathname: "/ask", params: { ask: t.ask.explainMore(feedback.takeaway) } })}
        />
        <Button label={last ? t.round.seeSummary : t.round.nextQuestion} height={44} icon={<Feather name="arrow-right" size={16} color="#fff" />} onPress={onNext} />
      </Footer>
    </View>
  );
}

export function Footer({ children }: { children: ReactNode }) {
  return <View style={{ marginTop: 18, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 }}>{children}</View>;
}

/**
 * 批改比平时慢: 交了以后过了 SLOW_MS 还没结果, 在下面出一条淡紫小条 (Folio + 一句「再等几秒」).
 * 平时批改 2 秒左右 (见 docs/ideas/learning-report.md 量到的数字), 正常情况看不到它;
 * 只是让等得久的人知道「还在弄, 没卡死」. 最长等多久由后端的总时限管 (超时会报「模型这会儿忙」).
 */
const SLOW_MS = 5000;

/** onTint: 放在淡紫底 (追问框) 里时用白底, 不然看不出来 */
export function SlowHint({ active, onTint = false }: { active: boolean; onTint?: boolean }) {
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
      style={{ marginTop: 14, flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, backgroundColor: onTint ? ui.card : ui.tab.lilac }}
    >
      <Art name="folio_lilac_calm" width={30} />
      <T variant="small" color={ui.ink} style={{ flex: 1, fontSize: 13.5, lineHeight: 19 }}>{t.slow}</T>
    </View>
  );
}
