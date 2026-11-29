/**
 * 自适应的一轮 (从学习报告开, 每一步由模型决定; 后端和网页见 docs/ideas/adaptive-tutor.md) 在手机上用到的几块,
 * 和网页 apps/web/src/features/learn/components/round/adaptive-parts.tsx 一一对应, 样子换成手机端的彩色方块风格:
 *   GoalsStrip     头部下面一排目标小卡 (最多 3 个): 状态 + 这一轮在它上面的对错 (代替题号进度条)
 *   TutorNote      Folio 说一句: 为什么出这道题 / 为什么先讲一讲 (对话气泡, 和提问页的回答一样)
 *   LessonStep     讲解卡: 同一个目标连错两次时, 先用原文讲一讲, 点「懂了，继续」
 *   PreparingNext  下一步还在后台准备 (模型在想下一题): Folio + 一句话 + 三个跳动的点
 */

import type { LearnGoal, LearnLesson } from "@askfolio/core/api";
import type { RoundStage } from "@askfolio/core/sse";
import { Feather } from "@expo/vector-icons";
import { useEffect, useRef, useState } from "react";
import { Animated, Easing, View } from "react-native";
import { Art } from "@/art/art";
import { useT } from "@/i18n";
import { border, font, iconSize, radius, space, typo, ui } from "@/theme";
import { listCard, Say, SayText, selectable, tint } from "@/ui/blocks";
import { Button } from "@/ui/button";
import { T } from "@/ui/text";
import { CitedText, SourceQuote } from "./parts";
import { OnTile, onTile } from "@/ui/on-tile";

/** 一排目标小卡: 正在练的那个淡紫底 + 紫边; 下面一格一格是这一轮在它上面的对错 (对 = 墨色, 错 = 橙色) */
export function GoalsStrip({ goals, current }: { goals: LearnGoal[]; current?: string }) {
  const t = useT().learn.adaptive;
  return (
    <View accessibilityLabel={t.goals} style={{ flexDirection: "row", gap: space[2] }}>
      {goals.map((g) => {
        const active = g.section_id === current && g.status === "practicing";
        return (
          <View
            key={g.section_id}
            accessibilityLabel={`${g.title} · ${t.status[g.status]}`}
            style={{
              ...listCard,
              flex: 1,
              minWidth: 0,
              paddingHorizontal: space[2],
              paddingVertical: space[2],
              borderRadius: radius.md,
              ...selectable(active),
            }}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: space[1] }}>
              <GoalMark status={g.status} />
              <T variant="small" color={ui.ink} numberOfLines={1} style={{ flex: 1, ...typo[13] }}>{g.title}</T>
            </View>
            <View style={{ marginTop: space[1.5], height: 4, flexDirection: "row", alignItems: "center", gap: space[0.5] }}>
              {g.attempts.length === 0 ? (
                <T variant="small" style={{ ...typo[11] }}>{t.notStarted}</T>
              ) : (
                g.attempts.map((right, i) => <View key={i} style={{ width: 12, height: 4, borderRadius: radius.pill, backgroundColor: right ? ui.fill : ui.art.peach }} />)
              )}
            </View>
          </View>
        );
      })}
    </View>
  );
}

/** 目标的状态小标: 练熟了 = 薄荷绿勾, 下次再看 = 奶油黄转圈箭头, 在练 = 空心圈 */
function GoalMark({ status }: { status: LearnGoal["status"] }) {
  if (status === "known")
    return (
      <View style={{ width: 15, height: 15, borderRadius: radius.pill, backgroundColor: tint("mint", 0.5), alignItems: "center", justifyContent: "center" }}>
        <Feather name="check" size={iconSize[10]} color={onTile.ok} />
      </View>
    );
  if (status === "later")
    return (
      <View style={{ width: 15, height: 15, borderRadius: radius.pill, backgroundColor: ui.cream, alignItems: "center", justifyContent: "center" }}>
        <Feather name="rotate-ccw" size={iconSize[10]} color={ui.warn} />
      </View>
    );
  return <View style={{ width: 15, height: 15, borderRadius: radius.pill, borderWidth: border.strong, borderColor: ui.lineStrong }} />;
}

/** Folio 说一句: 模型给的决策说明. 兜底出的题没有说明, 这时不显示 */
export function TutorNote({ note }: { note: string | null | undefined }) {
  if (!note) return null;
  return (
    <View style={{ marginBottom: space[4] }}>
      <Say on="card">
        <SayText>{note}</SayText>
      </Say>
    </View>
  );
}

/** 讲解卡: 淡紫方块里是讲解 (带 [n] 角标), 下面是原文出处, 最下面「懂了，继续」 */
export function LessonStep({ lesson, goal, onAck }: { lesson: LearnLesson; goal: string; onAck: () => Promise<void> }) {
  const t = useT().learn.adaptive;
  const [busy, setBusy] = useState(false);
  return (
    <View>
      <View style={{ borderRadius: radius.xl, backgroundColor: tint("lilac", 0.3), padding: space[4] }}>
        <OnTile>
          <T variant="eyebrow" color={onTile.brand} style={{ textTransform: "none", fontFamily: font.mono }}>{t.lesson(goal)}</T>
          <View style={{ marginTop: space[2] }}>
            <CitedText text={lesson.text} size={15} />
          </View>
        </OnTile>
      </View>
      <View style={{ marginTop: space[3], gap: space[2] }}>
        {lesson.sources.map((s, i) => (
          <SourceQuote key={s.name + i} index={i + 1} source={s} />
        ))}
      </View>
      <View style={{ marginTop: space[5], flexDirection: "row", justifyContent: "flex-end" }}>
        <Button
          label={t.gotIt}
          height={46}
          busy={busy}
          disabled={busy}
          onPress={async () => {
            setBusy(true);
            await onAck();
            setBusy(false);
          }}
        />
      </View>
    </View>
  );
}

/** 三个依次跳动的小点 */
function Dots() {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(v, { toValue: 3, duration: 1200, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [v]);
  return (
    <View style={{ flexDirection: "row", gap: space[1], alignItems: "flex-end", height: 10 }}>
      {[0, 1, 2].map((i) => (
        <Animated.View
          key={i}
          style={{
            width: 5,
            height: 5,
            borderRadius: radius.xs,
            backgroundColor: ui.brand,
            opacity: v.interpolate({ inputRange: [i, i + 0.5, i + 1], outputRange: [0.35, 1, 0.35], extrapolate: "clamp" }),
            transform: [{ translateY: v.interpolate({ inputRange: [i, i + 0.5, i + 1], outputRange: [0, -3, 0], extrapolate: "clamp" }) }],
          }}
        />
      ))}
    </View>
  );
}

/** 下一步还在后台准备: 淡紫底一条, Folio + 推送过来的进度 (还没收到时是「正在想下一题…」) + 跳动的点 */
export function PreparingNext({ stage = null }: { stage?: RoundStage | null }) {
  const t = useT().learn.adaptive;
  const text = stage ? t.stages[stage] : t.preparing;
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={text} style={{ marginTop: space[1.5], flexDirection: "row", alignItems: "center", gap: space[3], borderRadius: radius.lg, backgroundColor: ui.brandWash, paddingHorizontal: space[4], paddingVertical: space[4] }}>
      <Art name="folio_lilac_happy" width={30} />
      <T variant="body" color={ui.graphite} style={{ flexShrink: 1 }}>{text}</T>
      <Dots />
    </View>
  );
}
