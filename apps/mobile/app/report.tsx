/**
 * 学习报告 (手机端; 网页和桌面 App 是 /kb/{id}/report): 从学习页的「学习报告」方块进来.
 * 打开只读最近一份 (不自动生成: 生成要调模型).
 *
 *   上半截品牌紫海报 (2026-12-02 定稿 D3, design-drafts/out/v12): 返回 + 右上角半透明白胶囊「生成 / 重新生成」,
 *     小字「知识库 · 生成于哪天」, 大字一句结论 (比上次多掌握了几节 / 已掌握几节), 右边一叠报告纸 + Folio (features/learn/report-art.tsx)
 *   纸色面板滑上来: 三个数字 (已掌握 / 答对 / 学习天数, 白卡)
 *   下一步 (定稿 D1): 奶油黄大方块「按这份报告练一轮」, 学习插画, 左下角圆箭头 +「4 ★」(开着星星时)
 *   点评: Folio 说 (和网页的回答气泡一样; 模型写的两三句, 其余数字都是后端程序算的)
 *   每一节在哪一档: 分段进度条 (颜色和知识库标签上的一样) + 各档几节
 *   值得再看看: 待巩固的节, 带最近答错的那道题和原文 (点了看原文)
 *   已掌握 · 下一步 (去练: 开一轮只练这一节) · 你问过 (点了带着问题去提问页)
 */

import type { LearnReport } from "@askfolio/core/api";
import { formatDate } from "@askfolio/core/format";
import { reportHeadline } from "@askfolio/core/learn";
import { Feather } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { type ReactNode, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { generateReport, getLatestReport } from "@/api/client";
import { errorText } from "@/api/error-text";
import { useLoad } from "@/api/use-load";
import { Art } from "@/art/art";
import { SourceQuote } from "@/features/practice/parts";
import { useLocale, useT } from "@/i18n";
import { alpha, alphas, border, column, font, iconSize, pressedOpacity, radius, space, typo, ui } from "@/theme";
import { ReportArt } from "@/features/learn/report-art";
import { onTile } from "@/ui/on-tile";
import { useStarCost } from "@/features/stars/store";
import { StarCost } from "@/ui/star";
import { Button } from "@/ui/button";
import { listCard, Say, SayText, Tile } from "@/ui/blocks";
import { LoadState } from "@/ui/load-state";
import { Segments } from "@/ui/marks";
import { T } from "@/ui/text";
import { RoundButton } from "@/ui/round-button";
import { Divider } from "@/ui/divider";

const ORDER = ["star", "familiar", "learning", "review", "new"] as const;
const WHITE = "#ffffff";

export default function Report() {
  const t = useT();
  const r = t.learn.report;
  const locale = useLocale();
  const insets = useSafeAreaInsets();
  const { kb, title } = useLocalSearchParams<{ kb: string; title?: string }>();
  // report: undefined = 还没取到 (在取, 或没取到: 显示「再试一次」, 不当成「还没有报告」), null = 真的还没生成过
  const { data: report, failed, reload, set: setReport } = useLoad<LearnReport | null>(() => getLatestReport(kb), [kb]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function generate() {
    setBusy(true);
    setError(null);
    try {
      setReport(await generateReport(kb, locale));
    } catch (e) {
      setError(errorText(e, t));
    } finally {
      setBusy(false);
    }
  }

  // 大字结论 (和网页一样, 规则在 @askfolio/core/learn): 比上次多掌握了几节 / 已掌握几节 / 从第一节开始
  const { text: headline, gained } = report ? reportHeadline(report, r.headline) : { text: r.title, gained: 0 };
  const eyebrow = [title, report ? r.generatedAt(formatDate(report.created_at, locale)) : r.title].filter(Boolean).join(" · ");

  return (
    <View style={{ flex: 1, backgroundColor: ui.brand }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1 }}>
        {/* 品牌紫海报 */}
        <View style={{ ...column, width: "100%", paddingTop: insets.top + space[2], paddingHorizontal: space[5], minHeight: insets.top + 330 }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <RoundButton icon="chevron-left" label={r.back} tone="glass" />
            {report !== undefined && (
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={generate}
                style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: space[1.5], height: 36, paddingHorizontal: space[4], borderRadius: radius.pill, backgroundColor: alpha(WHITE, alphas[20]), opacity: pressed ? pressedOpacity : 1 })}
              >
                {busy ? <ActivityIndicator size="small" color={WHITE} /> : <Feather name="rotate-cw" size={iconSize[14]} color={WHITE} />}
                <T variant="small" color={WHITE} style={{ ...typo[13], fontFamily: font.medium }}>{busy ? r.generating : report ? r.regenerate : r.generate}</T>
              </Pressable>
            )}
          </View>
          <T variant="small" color={alpha(WHITE, alphas[75])} numberOfLines={1} style={{ marginTop: space[5], ...typo[12], maxWidth: "62%" }}>{eyebrow}</T>
          <Text style={{ marginTop: space[2], maxWidth: "52%", ...typo[22], fontFamily: font.medium, color: WHITE, letterSpacing: -0.4 }}>{headline}</Text>
          <View style={{ position: "absolute", right: space[5], top: insets.top + 96 }}>
            <ReportArt wow={gained > 0} />
          </View>
        </View>

        {/* 纸色面板 */}
        <View style={{ flex: 1, marginTop: -space[6], borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, backgroundColor: ui.paper }}>
          <View style={{ ...column, width: "100%", paddingHorizontal: space[5], paddingTop: space[5], paddingBottom: insets.bottom + space[10] }}>
            {error && <T variant="small" color={ui.danger} style={{ marginBottom: space[3] }}>{error}</T>}
            {report === undefined && <LoadState failed={failed} onRetry={reload} />}
            {report === null && (
              <View style={{ marginTop: space[6], alignItems: "center" }}>
                <Art name="learnWow" width={140} />
                <T variant="small" style={{ marginTop: space[4], ...typo[15], textAlign: "center", maxWidth: 290 }}>{r.none}</T>
              </View>
            )}
            {report && <Body report={report} />}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

function Body({ report }: { report: LearnReport }) {
  const t = useT();
  const cost = useStarCost("learn"); // 开一轮花几颗 (练习按钮上标出来)
  const r = t.learn.report;
  const percent = report.answers ? Math.round((report.right / report.answers) * 100) : 0;
  const prev = report.previous;
  // 分段进度条: 每一节一段, 按档排好 (已掌握在前), 颜色和知识库标签上的一样
  const segments = ORDER.flatMap((s) => Array.from({ length: report.counts[s] }, () => s));

  return (
    <View>
      {/* 三个数字: 已掌握 / 答对 / 学习天数 */}
      <View style={{ flexDirection: "row", gap: space[2] }}>
        <Stat value={String(report.known)} unit={` / ${report.sections_total}`} label={r.stats.known} />
        <Stat value={`${percent}%`} label={r.stats.correct} />
        <Stat value={String(report.active_days)} label={r.stats.days} />
      </View>

      {/* 下一步: 奶油黄大方块「按这份报告练一轮」(自适应的一轮: 目标是 report.next 里的几节, 每一步由模型按上一题定) */}
      {report.next.length > 0 && (
        <Tile
          color="butter"
          height={150}
          padding={18}
          style={{ marginTop: space[3] }}
          accessibilityLabel={r.practiceRound}
          onPress={() => router.push({ pathname: "/practice", params: { kb: report.kb_id, level: "report", report: report.id, title: t.learn.scope.fromReport } })}
        >
          <T variant="small" color={onTile.sub} style={{ ...typo[12] }}>{r.nextEyebrow(report.next.length)}</T>
          <T variant="body" color={onTile.ink} style={{ marginTop: space[1.5], width: "52%", ...typo[18], fontFamily: font.medium }}>{r.practiceRound}</T>
          <View style={{ position: "absolute", left: 18, bottom: 16, flexDirection: "row", alignItems: "center", gap: space[2] }}>
            <View style={{ width: 40, height: 40, borderRadius: radius.pill, backgroundColor: onTile.fill, alignItems: "center", justifyContent: "center" }}>
              <Feather name="arrow-right" size={iconSize[16]} color={onTile.onFill} />
            </View>
            {cost !== null && (
              <View style={{ height: 26, justifyContent: "center", paddingHorizontal: space[2], borderRadius: radius.pill, backgroundColor: onTile.card }}>
                <StarCost n={cost} color={onTile.ink} />
              </View>
            )}
          </View>
          <View pointerEvents="none" style={{ position: "absolute", right: -8, top: 18 }}>
            <Art name="learn" width={150} />
          </View>
        </Tile>
      )}
      {prev && <T variant="small" style={{ marginTop: space[3] }}>{r.sinceLast(report.practiced - prev.practiced, report.known - prev.known)}</T>}

      {/* 点评: Folio 说 (和网页的回答气泡一样) */}
      {report.commentary && (
        <View style={{ marginTop: space[4] }}>
          <Say>
            <SayText>{report.commentary}</SayText>
          </Say>
        </View>
      )}

      {report.answers === 0 && report.sections_total > 0 && <T variant="small" style={{ marginTop: space[4], ...typo[15] }}>{r.nothingYet}</T>}

      {report.sections_total > 0 && (
        <Section title={r.mastery}>
          <Segments states={segments} height={8} />
          <View style={{ marginTop: space[3], flexDirection: "row", flexWrap: "wrap", gap: space[3] }}>
            {ORDER.map((s) => (
              <View key={s} style={{ flexDirection: "row", alignItems: "center", gap: space[1.5] }}>
                <View style={{ width: 9, height: 9, borderRadius: radius.xs, backgroundColor: ui.state[s] }} />
                <T variant="small">{t.learn.states[s]}</T>
                <T variant="small" color={ui.ink} style={{ fontFamily: font.mono }}>{String(report.counts[s])}</T>
              </View>
            ))}
          </View>
        </Section>
      )}

      {report.weak.length > 0 && (
        <Section title={r.weak}>
          <View style={{ gap: space[3] }}>
            {report.weak.map((w) => (
              <View key={w.section_id} style={{ ...listCard, padding: space[4] }}>
                <T variant="body" style={{ fontFamily: font.medium }}>{w.title}</T>
                <T variant="small" numberOfLines={1} style={{ marginTop: space[0.5] }}>{w.doc_title}</T>
                {w.missed ? (
                  <T variant="small" style={{ marginTop: space[2] }}>
                    {r.lastMissed}
                    <T variant="small" color={ui.ink}>{w.missed}</T>
                  </T>
                ) : null}
                {w.source ? (
                  <View style={{ marginTop: space[2] }}>
                    <SourceQuote index={1} source={w.source} />
                  </View>
                ) : null}
              </View>
            ))}
          </View>
        </Section>
      )}

      {report.strong.length > 0 && (
        <Section title={r.strong}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }}>
            {report.strong.map((s) => (
              <View key={s.section_id} style={{ paddingVertical: space[1.5], paddingHorizontal: space[3], borderRadius: radius.pill, backgroundColor: ui.cream, borderWidth: border.hair, borderColor: ui.state.star }}>
                <T variant="small" color={ui.ink}>{s.title}</T>
              </View>
            ))}
          </View>
        </Section>
      )}

      {report.next.length > 0 && (
        <Section title={r.nextOneByOne}>
          <View style={{ ...listCard, overflow: "hidden" }}>
            {report.next.map((n, i) => (
              <View key={n.section_id} style={{ flexDirection: "row", alignItems: "center", gap: space[2], paddingVertical: space[3], paddingHorizontal: space[4] }}>
                {i > 0 && <Divider inset={space[4]} />}
                <View style={{ width: 9, height: 9, borderRadius: radius.xs, backgroundColor: ui.state[n.state] }} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <T variant="body" numberOfLines={1}>{n.title}</T>
                  <T variant="small" numberOfLines={1}>{n.doc_title}</T>
                </View>
                <Button
                  variant="outline"
                  label={r.practice}
                  height={36}
                  icon={cost !== null ? <StarCost n={cost} color={ui.ink} /> : undefined}
                  onPress={() =>
                    router.push({ pathname: "/practice", params: { kb: report.kb_id, level: "section", doc: n.doc_id, section: n.section_id, title: n.title } })
                  }
                />
              </View>
            ))}
          </View>
        </Section>
      )}

      {report.recent_questions.length > 0 && (
        <Section title={r.asked}>
          <View style={{ gap: space[2] }}>
            {report.recent_questions.map((q, i) => (
              <Pressable key={i} onPress={() => router.navigate({ pathname: "/ask", params: { ask: q } })}>
                <T variant="body" color={ui.graphite}>{`“${q}”`}</T>
              </Pressable>
            ))}
          </View>
        </Section>
      )}
    </View>
  );
}

/** 面板最上面的三个数字之一: 白卡, 等宽大数字 + 一行小字 */
function Stat({ value, unit, label }: { value: string; unit?: string; label: string }) {
  return (
    <View style={{ flex: 1, ...listCard, paddingHorizontal: space[3], paddingVertical: space[3] }}>
      <Text style={{ ...typo[22], fontFamily: font.mono, color: ui.ink }}>
        {value}
        {unit ? <Text style={{ ...typo[13], color: ui.soft }}>{unit}</Text> : null}
      </Text>
      <T variant="small" numberOfLines={1} style={{ marginTop: space[0.5], ...typo[12] }}>{label}</T>
    </View>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ marginTop: space[6] }}>
      <T variant="section" style={{ marginBottom: space[3] }}>{title}</T>
      {children}
    </View>
  );
}
