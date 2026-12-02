/**
 * 学习报告 (手机端; 网页和桌面 App 是 /kb/{id}/report): 从学习页的「学习报告」方块进来.
 * 打开只读最近一份 (不自动生成: 生成要调模型), 右上角「生成 / 重新生成」.
 *
 *   彩色方块: 已掌握 (紫色大块 + 每节的掌握度条) / 答对 / 学习天数, 下面一句和上一份比
 *   点评: Folio 说 (和网页的回答气泡一样; 模型写的两三句, 其余数字都是后端程序算的)
 *   每一节在哪一档: 分段进度条 (颜色和知识库标签上的一样) + 各档几节
 *   值得再看看: 待巩固的节, 带最近答错的那道题和原文 (点了看原文)
 *   已掌握 · 下一步 (去练: 开一轮只练这一节) · 你问过 (点了带着问题去提问页)
 */

import type { LearnReport } from "@askfolio/core/api";
import { formatDate } from "@askfolio/core/format";
import { Feather } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { type ReactNode, useState } from "react";
import { Pressable, View } from "react-native";
import { generateReport, getLatestReport } from "@/api/client";
import { errorText } from "@/api/error-text";
import { useLoad } from "@/api/use-load";
import { Art } from "@/art/art";
import { SourceQuote } from "@/features/practice/parts";
import { useLocale, useT } from "@/i18n";
import { border, font, iconSize, radius, space, typo, ui } from "@/theme";
import { useStarCost } from "@/features/stars/store";
import { StarCost } from "@/ui/star";
import { Button } from "@/ui/button";
import { listCard, Say, SayText, Tile, TileFigure, TileStat } from "@/ui/blocks";
import { LoadState } from "@/ui/load-state";
import { Segments } from "@/ui/marks";
import { T } from "@/ui/text";
import { Screen } from "@/ui/screen";
import { RoundButton } from "@/ui/round-button";
import { Divider } from "@/ui/divider";

const ORDER = ["star", "familiar", "learning", "review", "new"] as const;

export default function Report() {
  const t = useT();
  const r = t.learn.report;
  const locale = useLocale();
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

  return (
    <Screen>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <RoundButton icon="chevron-left" label={r.back} />
        {report !== undefined && (
          <Button
            variant={report ? "outline" : "primary"}
            label={busy ? r.generating : report ? r.regenerate : r.generate}
            busy={busy}
            disabled={busy}
            height={40}
            leading={busy ? undefined : <Feather name="star" size={iconSize[16]} color={report ? ui.ink : ui.onFill} />}
            onPress={generate}
          />
        )}
      </View>

      <T variant="eyebrow" style={{ marginTop: space[5] }} numberOfLines={1}>{title ?? ""}</T>
      <T variant="display" style={{ marginTop: space[3] }}>{r.title}</T>
      <T variant="greet" style={{ marginTop: space[2] }}>{r.description}</T>
      {error && <T variant="small" color={ui.danger} style={{ marginTop: space[3] }}>{error}</T>}

      {report === undefined && <LoadState failed={failed} onRetry={reload} />}
      {report === null && (
        <View style={{ marginTop: space[10], alignItems: "center" }}>
          <Art name="learnWow" width={140} />
          <T variant="small" style={{ marginTop: space[4], ...typo[15], textAlign: "center", maxWidth: 290 }}>{r.none}</T>
        </View>
      )}
      {report && <Body report={report} />}
    </Screen>
  );
}

function Body({ report }: { report: LearnReport }) {
  const t = useT();
  const cost = useStarCost("learn"); // 开一轮花几颗 (练习按钮上标出来)
  const r = t.learn.report;
  const locale = useLocale();
  const percent = report.answers ? Math.round((report.right / report.answers) * 100) : 0;
  const prev = report.previous;
  // 分段进度条: 每一节一段, 按档排好 (已掌握在前), 颜色和知识库标签上的一样
  const segments = ORDER.flatMap((s) => Array.from({ length: report.counts[s] }, () => s));

  return (
    <View>
      <T variant="eyebrow" style={{ marginTop: space[5], ...typo[11], textTransform: "none" }}>{r.generatedAt(formatDate(report.created_at, locale))}</T>

      {/* 彩色方块: 已掌握 (紫色大块, 带每节的掌握度条) + 答对 + 学习天数 */}
      <View style={{ marginTop: space[2], gap: space[3] }}>
        <Tile color="lilac" padding={20}>
          <TileStat label={r.stats.known} value={report.known} unit={` / ${report.sections_total}`} />
          {segments.length > 0 && (
            <View style={{ marginTop: space[3] }}>
              <Segments states={segments} height={9} />
            </View>
          )}
          <View style={{ position: "absolute", top: 16, right: 18, transform: [{ rotate: "10deg" }] }} pointerEvents="none">
            <Art name="folio_lilac_wow" width={50} />
          </View>
        </Tile>
        <View style={{ flexDirection: "row", gap: space[3] }}>
          <Tile color="butter" padding={16} style={{ flex: 1 }}>
            <TileFigure value={`${percent}%`} label={`${r.stats.correct} · ${report.right} / ${report.answers}`} />
          </Tile>
          <Tile color="mint" padding={16} style={{ flex: 1 }}>
            <TileFigure value={report.active_days} label={r.stats.days} />
          </Tile>
        </View>
      </View>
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
        <Section title={r.next}>
          {/* 自适应的一轮: 目标就是下面这几节 (后端从这份报告的 next 里取), 每一步由模型按你上一题的作答来定 */}
          <View style={{ marginBottom: space[3] }}>
            <Button
              label={r.practiceRound}
              height={48}
              leading={<Feather name="star" size={iconSize[16]} color={ui.onFill} />}
              icon={cost !== null ? <StarCost n={cost} color={ui.onFill} /> : undefined}
              onPress={() => router.push({ pathname: "/practice", params: { kb: report.kb_id, level: "report", report: report.id, title: t.learn.scope.fromReport } })}
            />
          </View>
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

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ marginTop: space[6] }}>
      <T variant="section" style={{ marginBottom: space[3] }}>{title}</T>
      {children}
    </View>
  );
}
