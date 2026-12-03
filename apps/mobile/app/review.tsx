/**
 * 复习 (间隔重复, 手机; 网页是 /kb/{id}/review): 以前答过的题, 快忘的时候再拿出来. 不调模型, 不花星星.
 * 从学习页的紫色大方块进来 (有到期的卡片时它就是复习, 2026-12-02 定稿 A2). 后端 app/modules/learn/review/ (FSRS 排期).
 *
 *   R1 选择题            紫色题卡 + 选项; 选完马上判 (对 = 记得, 错 = 忘了), Folio 说讲解, 底下「下次复习：几天后」+「下一张」
 *   R2 闪卡 / 用自己的话讲  先想, 「看答案」翻到背面 (要点 + 讲解 + 原文); 自评四块彩色方块 (忘了 / 有点难 / 记得 / 很简单), 评完下一张
 *   R3 复习完             记住几张、忘了几张、下一批什么时候到期; 主按钮接着练下一节 (core 的 learnHero)
 */

import type { LearnDocument } from "@askfolio/core/learn";
import { fromOverview, learnHero, reviewTally } from "@askfolio/core/learn";
import type { components } from "@askfolio/core/api";
import { formatRelative } from "@askfolio/core/format";
import { Feather } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getLearnOverview, getReviewDeck, reviewCard } from "@/api/client";
import { errorText } from "@/api/error-text";
import { useLoad } from "@/api/use-load";
import { Art, type ArtName } from "@/art/art";
import { SourceQuote } from "@/features/practice/parts";
import { useStarCost } from "@/features/stars/store";
import { useLocale, useT } from "@/i18n";
import { alpha, alphas, border, column, font, iconSize, pressedOpacity, radius, space, typo, ui } from "@/theme";
import { listCard, ResultMark, Say, SayText, tint } from "@/ui/blocks";
import { Button } from "@/ui/button";
import { LoadState } from "@/ui/load-state";
import { onTile, OnTile } from "@/ui/on-tile";
import { StarCost } from "@/ui/star";
import { T } from "@/ui/text";

type Card = components["schemas"]["ReviewCard"];
type Outcome = components["schemas"]["ReviewOutcome"];
type Rating = components["schemas"]["ReviewAnswer"]["rating"];

export default function Review() {
  const t = useT();
  const insets = useSafeAreaInsets();
  const { kb, title } = useLocalSearchParams<{ kb: string; title?: string }>();
  const { data: deck, failed, reload } = useLoad(() => getReviewDeck(kb), [kb]);
  const [index, setIndex] = useState(0);
  const [outcomes, setOutcomes] = useState<Outcome[]>([]);
  const cards = deck?.cards ?? [];
  const card = cards[index];
  const done = deck !== undefined && !card;

  return (
    <View style={{ flex: 1, backgroundColor: ui.paper, paddingTop: insets.top }}>
      <View style={{ ...column, width: "100%", paddingHorizontal: space[5], paddingTop: space[2] }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <T variant="small" numberOfLines={1} style={{ flex: 1 }}>{t.learn.review.page(title ?? "")}</T>
          {cards.length > 0 && !done && <T variant="small" style={{ fontFamily: font.mono, marginRight: space[3] }}>{t.learn.review.progress(index + 1, cards.length)}</T>}
          <Pressable accessibilityRole="button" accessibilityLabel={t.ui.close} onPress={() => router.back()} hitSlop={10}>
            <Feather name="x" size={iconSize[20]} color={ui.graphite} />
          </Pressable>
        </View>
        {cards.length > 0 && !done && (
          <View style={{ marginTop: space[2], flexDirection: "row", gap: space[0.5] }}>
            {cards.map((c, i) => (
              <View key={c.id} style={{ flex: 1, height: 4, borderRadius: radius.pill, backgroundColor: i < index ? ui.fill : i === index ? ui.brand : ui.track }} />
            ))}
          </View>
        )}
      </View>
      <ScrollView contentContainerStyle={{ ...column, width: "100%", paddingHorizontal: space[5], paddingTop: space[4], paddingBottom: insets.bottom + space[10] }}>
        {deck === undefined && <LoadState failed={failed} onRetry={reload} />}
        {card && (
          <CardView
            key={card.id}
            card={card}
            onDone={(o) => {
              setOutcomes((prev) => [...prev, o]);
              setIndex((i) => i + 1);
            }}
          />
        )}
        {done && <Finished kbId={kb} outcomes={outcomes} />}
      </ScrollView>
    </View>
  );
}

function CardView({ card, onDone }: { card: Card; onDone: (o: Outcome) => void }) {
  const t = useT();
  const r = t.learn.review;
  const locale = useLocale();
  const [chosen, setChosen] = useState<number | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const isChoice = card.kind === "choice" && !!card.choices;

  async function send(rating: Rating, choice: number | null = null) {
    setBusy(true);
    setError(null);
    try {
      const o = await reviewCard(card.id, { rating, choice });
      // 选择题: 先看对错和讲解, 再点「下一张」; 自己评的: 评完直接下一张
      if (isChoice) setOutcome(o);
      else onDone(o);
    } catch (e) {
      setError(errorText(e, t));
    } finally {
      setBusy(false);
    }
  }

  const explanation = card.explanation.replace(/\s*\[\d+\]/g, "");
  return (
    <View>
      {/* 题卡: 选择题是紫色题卡 (和做题页一样); 闪卡 / 讲一讲没翻面时也是, 翻过来是白卡 */}
      {!revealed ? (
        <View style={{ borderRadius: radius.xl, backgroundColor: ui.flashcard, padding: space[5], minHeight: 150, overflow: "hidden" }}>
          <Text style={{ ...typo[12], fontFamily: font.mono, color: alpha(ui.onFill, alphas[75]) }}>{r.reps(card.reps)}</Text>
          <Text style={{ marginTop: space[2], ...typo[18], fontFamily: font.medium, color: ui.onFill }}>{card.prompt}</Text>
          <Text style={{ position: "absolute", right: 12, bottom: -36, fontSize: 130, lineHeight: 150, fontFamily: font.medium, color: alpha(ui.onFill, alphas[12]) }}>?</Text>
        </View>
      ) : (
        <View style={{ ...listCard, padding: space[5] }}>
          <T variant="small">{card.prompt}</T>
          <T variant="body" style={{ marginTop: space[2], ...typo[18] }}>{String(card.answer)}</T>
          {explanation ? <T variant="small" style={{ marginTop: space[3], ...typo[15] }}>{explanation}</T> : null}
          {card.sources?.[0] ? (
            <View style={{ marginTop: space[3] }}>
              <SourceQuote index={1} source={card.sources?.[0]} />
            </View>
          ) : null}
        </View>
      )}

      {isChoice && (
        <View style={{ marginTop: space[4], gap: space[2] }}>
          {card.choices!.map((c, i) => {
            const correct = outcome !== null && i === card.answer;
            const wrongPick = outcome !== null && chosen === i && !correct;
            return (
              <Pressable
                key={i}
                accessibilityRole="button"
                disabled={busy || outcome !== null}
                onPress={() => {
                  setChosen(i);
                  void send("good", i);
                }}
                style={({ pressed }) => ({
                  flexDirection: "row",
                  alignItems: "center",
                  gap: space[3],
                  padding: space[3],
                  borderRadius: radius.md,
                  backgroundColor: ui.card,
                  borderWidth: correct ? 2 : border.hair,
                  borderColor: correct ? ui.ok : ui.line,
                  opacity: wrongPick ? 0.5 : pressed ? pressedOpacity : 1,
                })}
              >
                <View style={{ width: 24, height: 24, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: correct ? ui.ok : ui.paper }}>
                  <Text style={{ ...typo[12], fontFamily: font.mono, color: correct ? ui.onFill : ui.ink }}>{String.fromCharCode(65 + i)}</Text>
                </View>
                <T variant="body" style={{ flex: 1, textDecorationLine: wrongPick ? "line-through" : "none" }}>{c}</T>
              </Pressable>
            );
          })}
        </View>
      )}

      {isChoice && outcome && (
        <View style={{ marginTop: space[4] }}>
          {explanation ? (
            <Say>
              <SayText>{explanation}</SayText>
            </Say>
          ) : null}
          <T variant="small" style={{ marginTop: space[4], textAlign: "center" }}>
            {`${outcome.right ? r.right : r.wrong} · ${r.nextIn(formatRelative(outcome.next_due, locale))}`}
          </T>
          <View style={{ marginTop: space[3] }}>
            <Button label={r.next} height={52} onPress={() => onDone(outcome)} />
          </View>
        </View>
      )}

      {!isChoice && !revealed && (
        <View style={{ marginTop: space[5] }}>
          <Button label={r.showAnswer} height={52} onPress={() => setRevealed(true)} />
        </View>
      )}

      {!isChoice && revealed && (
        <View style={{ marginTop: space[5] }}>
          <T variant="small" style={{ textAlign: "center" }}>{r.rate}</T>
          <View style={{ marginTop: space[3], flexDirection: "row", gap: space[2] }}>
            {RATES.map(({ rating, color, face }) => (
              <Pressable
                key={rating}
                accessibilityRole="button"
                disabled={busy}
                onPress={() => void send(rating)}
                style={({ pressed }) => ({ flex: 1, alignItems: "center", gap: space[1], paddingVertical: space[3], borderRadius: radius.lg, backgroundColor: tint(color, 0.4), opacity: pressed ? pressedOpacity : 1 })}
              >
                <OnTile>
                  <Art name={face} width={34} />
                </OnTile>
                <Text style={{ ...typo[13], fontFamily: font.medium, color: onTile.ink }}>{r.ratings[rating]}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      )}

      {error && <T variant="small" color={ui.danger} style={{ marginTop: space[3] }}>{error}</T>}
    </View>
  );
}

// 自评四档: 和做题页闪卡自评的方块同一种 (彩色方块 + 不同表情的 Folio), 多一档
const RATES: { rating: Rating; color: "peach" | "butter" | "mint" | "sky"; face: ArtName }[] = [
  { rating: "again", color: "peach", face: "folio_peach_sad" },
  { rating: "hard", color: "butter", face: "folio_butter_calm" },
  { rating: "good", color: "mint", face: "folio_mint_happy" },
  { rating: "easy", color: "sky", face: "folio_sky_wow" },
];

/** R3 复习完: 记住几张、忘了几张、下一批什么时候; 主按钮接着练下一节 */
function Finished({ kbId, outcomes }: { kbId: string; outcomes: Outcome[] }) {
  const t = useT();
  const r = t.learn.review;
  const locale = useLocale();
  const cost = useStarCost("learn");
  const tally = reviewTally(outcomes);
  const [docs, setDocs] = useState<LearnDocument[] | null>(null);
  useEffect(() => {
    getLearnOverview(kbId)
      .then((o) => setDocs(fromOverview(o).documents))
      .catch(() => setDocs([]));
  }, [kbId]);
  const hero = docs ? learnHero(docs, null) : null;
  const next = hero?.kind === "next" ? hero : null;

  if (!outcomes.length) {
    return (
      <View style={{ alignItems: "center", marginTop: space[10] }}>
        <Art name="learnWow" width={150} />
        <T variant="small" style={{ marginTop: space[4], ...typo[15], textAlign: "center" }}>{r.doneBody(0)}</T>
        <View style={{ marginTop: space[5], alignSelf: "stretch" }}>
          <Button variant="outline" label={t.learn.summary.done} height={48} onPress={() => router.back()} />
        </View>
      </View>
    );
  }
  return (
    <View style={{ alignItems: "center" }}>
      <Art name="learnWow" width={160} />
      <T variant="display" style={{ marginTop: space[3], ...typo[26], textAlign: "center" }}>{r.todayDone}</T>
      <T variant="small" style={{ marginTop: space[2], ...typo[15], textAlign: "center" }}>{r.tally(outcomes.length, tally.forgot)}</T>
      <View style={{ ...listCard, alignSelf: "stretch", marginTop: space[5], paddingHorizontal: space[4] }}>
        <Line first label={r.remembered} value={String(tally.remembered)} color={ui.ok} mark={<ResultMark right />} />
        {tally.forgot > 0 && <Line label={r.forgot} value={String(tally.forgot)} color={ui.stateText.review} mark={<ResultMark right={false} />} />}
        {tally.nextDue && <Line label={r.nextBatch} value={formatRelative(tally.nextDue, locale)} color={ui.graphite} />}
      </View>
      <View style={{ alignSelf: "stretch", marginTop: space[6], gap: space[2] }}>
        {next && (
          <Button
            label={t.learn.summary.next(next.section.title)}
            height={52}
            icon={cost !== null ? <StarCost n={cost} color={ui.onFill} /> : undefined}
            onPress={() =>
              router.replace({ pathname: "/practice", params: { kb: kbId, level: "section", doc: next.doc.id, section: next.section.id, state: next.section.state, title: next.section.title } })
            }
          />
        )}
        <Button variant={next ? "plain" : "outline"} label={t.learn.summary.done} height={next ? 40 : 48} onPress={() => router.back()} />
      </View>
    </View>
  );
}

function Line({ label, value, color, mark, first = false }: { label: string; value: string; color: string; mark?: React.ReactNode; first?: boolean }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space[2], paddingVertical: space[3], borderTopWidth: first ? 0 : border.hair, borderColor: ui.line }}>
      {mark}
      <T variant="body" style={{ flex: 1 }}>{label}</T>
      <Text style={{ ...typo[15], fontFamily: font.mono, color }}>{value}</Text>
    </View>
  );
}
