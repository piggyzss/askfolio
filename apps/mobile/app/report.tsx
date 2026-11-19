/**
 * 学习报告 (手机端; 网页和桌面 App 是 /kb/{id}/report): 从知识库页的「学习报告」进来.
 * 打开只读最近一份 (不自动生成: 生成要调模型), 右上角「生成 / 重新生成」.
 *
 *   几个大数字 (已掌握 / 练过 / 答对 / 学习天数 / 提过的问题) + 和上一份比
 *   点评 (淡紫底, 模型写的两三句; 其余数字都是后端程序算的)
 *   每一节在哪一档: 分段进度条 (颜色和书架上的一样) + 各档几节
 *   值得再看看: 待巩固的节, 带最近答错的那道题和原文 (点了看原文)
 *   金星 · 下一步 (去练: 开一轮只练这一节) · 你问过 (点了带着问题去提问页)
 */

import type { LearnReport } from "@askfolio/core/api";
import { errorMessage, isApiError } from "@askfolio/core/api";
import { formatDate } from "@askfolio/core/format";
import { Feather } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { type ReactNode, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { generateReport, getLatestReport } from "@/api/client";
import { Art } from "@/art/art";
import { SourceQuote } from "@/features/practice/parts";
import { useLocale, useT } from "@/i18n";
import { font, ui } from "@/theme";
import { Button } from "@/ui/button";
import { IndexCard, Segments } from "@/ui/paper";
import { T } from "@/ui/text";

const ORDER = ["star", "familiar", "learning", "review", "new"] as const;

export default function Report() {
  const t = useT();
  const r = t.learn.report;
  const locale = useLocale();
  const insets = useSafeAreaInsets();
  const { kb, title } = useLocalSearchParams<{ kb: string; title?: string }>();
  const [report, setReport] = useState<LearnReport | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getLatestReport(kb).then(setReport).catch(() => setReport(null));
  }, [kb]);

  async function generate() {
    setBusy(true);
    setError(null);
    try {
      setReport(await generateReport(kb, locale));
    } catch (e) {
      setError(isApiError(e) ? errorMessage(e, t) : t.auth.errors.failed);
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView style={{ backgroundColor: ui.paper }} contentContainerStyle={{ paddingTop: insets.top + 8, paddingHorizontal: 22, paddingBottom: insets.bottom + 40 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={r.back}
          onPress={() => router.back()}
          style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: ui.card, borderWidth: 1, borderColor: ui.line }}
        >
          <Feather name="chevron-left" size={20} color={ui.ink} />
        </Pressable>
        {report !== undefined && (
          <Button
            variant={report ? "outline" : "primary"}
            label={busy ? r.generating : report ? r.regenerate : r.generate}
            busy={busy}
            disabled={busy}
            height={40}
            leading={busy ? undefined : <Feather name="star" size={15} color={report ? ui.ink : "#fff"} />}
            onPress={generate}
          />
        )}
      </View>

      <T variant="eyebrow" style={{ marginTop: 22 }} numberOfLines={1}>{title ?? ""}</T>
      <T variant="display" style={{ marginTop: 14 }}>{r.title}</T>
      <T variant="greet" style={{ marginTop: 8 }}>{r.description}</T>
      {error && <T variant="small" color={ui.danger} style={{ marginTop: 12 }}>{error}</T>}

      {report === undefined && <ActivityIndicator style={{ marginTop: 40 }} color={ui.brand} />}
      {report === null && (
        <View style={{ marginTop: 40, alignItems: "center" }}>
          <Art name="learnWow" width={140} />
          <T variant="small" style={{ marginTop: 18, fontSize: 14, lineHeight: 21, textAlign: "center", maxWidth: 290 }}>{r.none}</T>
        </View>
      )}
      {report && <Body report={report} />}
    </ScrollView>
  );
}

function Body({ report }: { report: LearnReport }) {
  const t = useT();
  const r = t.learn.report;
  const locale = useLocale();
  const percent = report.answers ? Math.round((report.right / report.answers) * 100) : 0;
  const prev = report.previous;
  const figures: { label: string; value: string | number; sub?: string }[] = [
    { label: r.stats.known, value: report.known, sub: r.ofTotal(report.known, report.sections_total) },
    { label: r.stats.practiced, value: report.practiced, sub: r.ofTotal(report.practiced, report.sections_total) },
    { label: r.stats.correct, value: `${percent}%`, sub: `${report.right} / ${report.answers}` },
    { label: r.stats.days, value: report.active_days },
    { label: r.stats.asked, value: report.asked },
  ];
  // 分段进度条: 每一节一段, 按档排好 (金星在前), 颜色和书架上的一样
  const segments = ORDER.flatMap((s) => Array.from({ length: report.counts[s] }, () => s));

  return (
    <View>
      <T variant="eyebrow" style={{ marginTop: 22, fontSize: 10, textTransform: "none" }}>{r.generatedAt(formatDate(report.created_at, locale))}</T>

      <IndexCard style={{ marginTop: 10 }}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: 18 }}>
          {figures.map((f) => (
            <View key={f.label} style={{ width: "50%" }}>
              <T variant="small">{f.label}</T>
              <T variant="display" style={{ marginTop: 4, fontSize: 28, lineHeight: 32 }}>{String(f.value)}</T>
              {f.sub ? <T variant="small" style={{ marginTop: 2, fontFamily: font.mono, fontSize: 11 }}>{f.sub}</T> : null}
            </View>
          ))}
        </View>
        {prev && (
          <T variant="small" style={{ marginTop: 16, paddingTop: 12, borderTopWidth: 1, borderColor: ui.line, lineHeight: 19 }}>
            {r.sinceLast(report.practiced - prev.practiced, report.known - prev.known)}
          </T>
        )}
      </IndexCard>

      {report.commentary && (
        <View style={{ marginTop: 14, flexDirection: "row", gap: 10, padding: 16, borderRadius: 16, backgroundColor: ui.tab.lilac }}>
          <Feather name="star" size={15} color={ui.brand} style={{ marginTop: 3 }} />
          <T variant="body" style={{ flex: 1, lineHeight: 23 }}>{report.commentary}</T>
        </View>
      )}

      {report.answers === 0 && report.sections_total > 0 && <T variant="small" style={{ marginTop: 16, fontSize: 14 }}>{r.nothingYet}</T>}

      {report.sections_total > 0 && (
        <Section title={r.mastery}>
          <Segments states={segments} height={8} />
          <View style={{ marginTop: 12, flexDirection: "row", flexWrap: "wrap", gap: 14 }}>
            {ORDER.map((s) => (
              <View key={s} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <View style={{ width: 9, height: 9, borderRadius: 3, backgroundColor: ui.state[s] }} />
                <T variant="small">{t.learn.states[s]}</T>
                <T variant="small" color={ui.ink} style={{ fontFamily: font.mono }}>{String(report.counts[s])}</T>
              </View>
            ))}
          </View>
        </Section>
      )}

      {report.weak.length > 0 && (
        <Section title={r.weak}>
          <View style={{ gap: 12 }}>
            {report.weak.map((w) => (
              <IndexCard key={w.section_id}>
                <T variant="body" style={{ fontFamily: font.medium }}>{w.title}</T>
                <T variant="small" numberOfLines={1} style={{ marginTop: 2 }}>{w.doc_title}</T>
                {w.missed ? (
                  <T variant="small" style={{ marginTop: 10, lineHeight: 19 }}>
                    {r.lastMissed}
                    <T variant="small" color={ui.ink}>{w.missed}</T>
                  </T>
                ) : null}
                {w.source ? (
                  <View style={{ marginTop: 10 }}>
                    <SourceQuote index={1} source={w.source} />
                  </View>
                ) : null}
              </IndexCard>
            ))}
          </View>
        </Section>
      )}

      {report.strong.length > 0 && (
        <Section title={r.strong}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {report.strong.map((s) => (
              <View key={s.section_id} style={{ paddingVertical: 6, paddingHorizontal: 12, borderRadius: 999, backgroundColor: "#fff8d6", borderWidth: 1, borderColor: ui.note.line }}>
                <T variant="small" color={ui.ink}>{s.title}</T>
              </View>
            ))}
          </View>
        </Section>
      )}

      {report.next.length > 0 && (
        <Section title={r.next}>
          <IndexCard padding={0}>
            {report.next.map((n, i) => (
              <View key={n.section_id} style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 12, paddingHorizontal: 16, borderTopWidth: i ? 1 : 0, borderColor: ui.line }}>
                <View style={{ width: 9, height: 9, borderRadius: 3, backgroundColor: ui.state[n.state] }} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <T variant="body" numberOfLines={1}>{n.title}</T>
                  <T variant="small" numberOfLines={1}>{n.doc_title}</T>
                </View>
                <Button
                  variant="outline"
                  label={r.practice}
                  height={36}
                  onPress={() =>
                    router.push({ pathname: "/practice", params: { kb: report.kb_id, level: "section", doc: n.doc_id, section: n.section_id, title: n.title } })
                  }
                />
              </View>
            ))}
          </IndexCard>
        </Section>
      )}

      {report.recent_questions.length > 0 && (
        <Section title={r.asked}>
          <View style={{ gap: 10 }}>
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
    <View style={{ marginTop: 28 }}>
      <T variant="section" style={{ fontSize: 18, marginBottom: 12 }}>{title}</T>
      {children}
    </View>
  );
}
