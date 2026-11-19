/**
 * 学习 (首页, 设计稿 apps/mobile/design/learn.png):
 *   页面头部: 日期 → 「Learn」→ 灰色问候 (几节在等你复习), 右上角紫色 Folio
 *   一叠紫色题卡: 没做完的那一轮 (第几题) 或者下一节, 白色「Continue / Start」
 *   Your shelf: 每份文档一张索引卡 (小文档图标 + 名字 + 节数, 右边进度环, 下面每节一段的进度条)
 * 数据来自后端的 Learn 总览, 规则和网页同一套 (@askfolio/core/learn), 见 features/home/use-learn-home.ts.
 * 紫色题卡的「继续 / 开始」、点书架上的一份文档: 去做题 (app/practice.tsx).
 */

import { isKnown, ROUND_LENGTH } from "@askfolio/core/learn";
import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { type LearnHome, useLearnHome } from "@/features/home/use-learn-home";
import { useLocale, useT } from "@/i18n";
import { font, shadow, ui } from "@/theme";
import { Button } from "@/ui/button";
import { ART_COLORS, DocIcon, IndexCard, PageHeader, ProgressRing, Segments } from "@/ui/paper";
import { EmptyState } from "@/ui/empty";
import { T } from "@/ui/text";

function greetingKey(hour: number) {
  return hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening";
}

/** 日期那一行: 「Thursday · Nov 19, 2026」/「2026年11月19日 · 星期四」 */
export function todayLine(locale: string) {
  const now = new Date();
  if (locale === "zh") return `${now.getFullYear()}年${now.getMonth() + 1}月${now.getDate()}日 · ${now.toLocaleDateString("zh-CN", { weekday: "long" })}`;
  return `${now.toLocaleDateString("en-US", { weekday: "long" })} · ${now.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`;
}

/** 一叠紫色题卡: 后面两张浅紫的往左右歪, 最前面一张品牌紫 */
function Deck({ home }: { home: LearnHome }) {
  const t = useT();
  const h = t.mobile.home;
  const u = home.unfinished;
  const n = home.next;
  if (!u && !n) return null;
  // 接着做: 读那一轮; 下一节: 开一轮只练这一节
  const go = () =>
    u
      ? router.push({ pathname: "/practice", params: { round: u.unfinished.roundId, title } })
      : router.push({ pathname: "/practice", params: { kb: n!.library.kb.id, level: "section", doc: n!.doc.id, section: n!.section.id, title } });
  const eyebrow = u ? h.continueEyebrow(u.doc?.title ?? u.library.kb.name) : h.nextEyebrow(n!.doc.title);
  const title = u ? (u.section?.title ?? u.doc?.title ?? u.library.kb.name) : n!.section.title;
  const answered = u ? u.unfinished.answered : 0;
  return (
    <View style={{ marginTop: 40, height: 214 }}>
      <View style={{ position: "absolute", inset: 0, borderRadius: 22, backgroundColor: ui.deck.back, transform: [{ translateY: -30 }, { rotate: "4deg" }, { scale: 0.9 }] }} />
      <View style={{ position: "absolute", inset: 0, borderRadius: 22, backgroundColor: ui.deck.middle, transform: [{ translateY: -16 }, { rotate: "-3.5deg" }, { scale: 0.95 }] }} />
      <View
        style={{
          position: "absolute",
          inset: 0,
          borderRadius: 22,
          backgroundColor: ui.deck.front,
          padding: 20,
          paddingBottom: 18,
          transform: [{ rotate: "-1deg" }],
          boxShadow: shadow.deck,
        }}
      >
        <T variant="eyebrow" color="rgba(255,255,255,0.72)" numberOfLines={1}>{eyebrow}</T>
        <T variant="title" color="#ffffff" numberOfLines={3} style={{ marginTop: 10 }}>{title}</T>
        <View style={{ marginTop: "auto", flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between" }}>
          <View>
            {u ? (
              <View style={{ flexDirection: "row", gap: 4 }}>
                {Array.from({ length: ROUND_LENGTH }, (_, i) => (
                  <View key={i} style={{ width: 13, height: 4, borderRadius: 2, backgroundColor: i < answered ? "#ffffff" : "rgba(255,255,255,0.3)" }} />
                ))}
              </View>
            ) : null}
            <T variant="small" color="rgba(255,255,255,0.78)" style={{ marginTop: 7 }}>
              {u ? h.questionOf(answered + 1, ROUND_LENGTH) : h.questions(ROUND_LENGTH)}
            </T>
          </View>
          <Button
            variant="light"
            label={u ? h.continue : h.start}
            height={44}
            icon={<Feather name="arrow-right" size={16} color={ui.ink} />}
            onPress={go}
          />
        </View>
      </View>
    </View>
  );
}

export default function Learn() {
  const t = useT();
  const h = t.mobile.home;
  const locale = useLocale();
  const insets = useSafeAreaInsets();
  const { data, error, refreshing, refresh } = useLearnHome();
  const documents = data?.libraries.flatMap((l) => l.documents.map((doc) => ({ ...doc, kbId: l.kb.id }))) ?? [];

  return (
    <ScrollView
      style={{ backgroundColor: ui.paper }}
      contentContainerStyle={{ paddingTop: insets.top + 8, paddingHorizontal: 22, paddingBottom: 40 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={ui.brand} />}
    >
      <PageHeader
        eyebrow={todayLine(locale)}
        title={h.title}
        greet={
          data
            ? `${h.greeting[greetingKey(new Date().getHours())]}\n${data.libraries.length ? h.waiting(data.counts.review, data.counts.fresh) : h.firstTime}`
            : undefined
        }
        folioColor={data?.libraries.length === 0 ? undefined : "lilac"}
      />

      {error && !data && <T variant="small" style={{ marginTop: 30, textAlign: "center" }}>{h.loadFailed}</T>}

      {data && data.libraries.length === 0 && (
        <EmptyState art="learn" title={t.mobile.empty.learn.title} body={t.mobile.empty.learn.body} action={h.createFirst} onAction={() => router.push("/new-library")} step={0} />
      )}

      {data && <Deck home={data} />}

      {documents.length > 0 && (
        <>
          <View style={{ marginTop: 34, flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" }}>
            <T variant="section">{h.shelf}</T>
            <T variant="small" style={{ fontSize: 14 }}>{h.documents(documents.length)}</T>
          </View>
          <View style={{ marginTop: 12, gap: 12 }}>
            {documents.map((doc, i) => {
              const color = ART_COLORS[i % ART_COLORS.length];
              const states = doc.sections.map((s) => s.state);
              const known = states.filter(isKnown).length;
              const review = states.filter((s) => s === "review").length;
              return (
                // 点一份文档: 开一轮练整份文档 (每道题出自其中一节)
                <Pressable
                  key={doc.id}
                  accessibilityRole="button"
                  disabled={!states.length}
                  onPress={() => router.push({ pathname: "/practice", params: { kb: doc.kbId, level: "document", doc: doc.id, title: doc.title } })}
                  style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}
                >
                <IndexCard tab={ui.tab[color]} padding={15}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                    <DocIcon color={ui.art[color]} width={34} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <T variant="body" numberOfLines={1} style={{ fontSize: 16, fontFamily: font.medium }}>{doc.title}</T>
                      <T variant="small" style={{ marginTop: 2 }}>{h.docMeta(states.length, known, review)}</T>
                    </View>
                    <ProgressRing value={known} total={states.length} />
                  </View>
                  {states.length > 0 && (
                    <View style={{ marginTop: 14 }}>
                      <Segments states={states} />
                    </View>
                  )}
                </IndexCard>
                </Pressable>
              );
            })}
          </View>
        </>
      )}
    </ScrollView>
  );
}
