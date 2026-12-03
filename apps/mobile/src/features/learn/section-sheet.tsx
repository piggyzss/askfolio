/**
 * 章节详情 (文档页点一节, 从底部升起; 网页是 features/learn/components/home/section-drawer.tsx, 同一个接口、同一套文案):
 *   头部      淡紫方块: 「02 / 06 · hooks.md」+ 状态胶囊, 章节名, 一句依据 (上次答对 2 / 3 题 · 11月21日)
 *             头部固定淡紫, 不跟着状态换颜色: 待巩固是粉色, 不拿粉色铺底 (样式规范 12.5), 状态交给胶囊
 *   答过的题   一张白卡, 细线分隔 (ui/divider.tsx, 左右和内容对齐): 对 / 再看看的小图块 + 题目 + 题型 · 哪天; 最新的在前;
 *             点一题展开当时的讲解 (带出处角标) 和原文引用 (和网页一样), 一次只开一题
 *   底部      墨黑「练习这一节」; 练过的节「再练一次」; 有没做完的一轮「继续 · 2/10」
 */

import type { LearnSectionDetail } from "@askfolio/core/api";
import { formatMonthDay } from "@askfolio/core/format";
import { againLabel, continueLabel, type LearnDocument, modeOfKind, sectionNumber, stateReason, type Unfinished, unfinishedAt } from "@askfolio/core/learn";
import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import { getLearnSection } from "@/api/client";
import { errorText } from "@/api/error-text";
import { useLocale, useT } from "@/i18n";
import { alpha, alphas, font, iconSize, radius, space, typo, ui } from "@/theme";
import { listCard, ResultMark, StatePill, Tile } from "@/ui/blocks";
import { useStarCost } from "@/features/stars/store";
import { StarCost } from "@/ui/star";
import { Button } from "@/ui/button";
import { Item, Reveal, Swap } from "@/ui/motion";
import { CitedText, SourceQuote } from "@/features/practice/parts";
import { Sheet } from "@/ui/sheet";
import { T } from "@/ui/text";
import { onTile } from "@/ui/on-tile";
import { Divider } from "@/ui/divider";

export function SectionSheet({
  kbId,
  doc,
  sectionId,
  unfinished,
  onClose,
}: {
  kbId: string;
  doc: LearnDocument;
  sectionId: string | null;
  unfinished: Unfinished;
  onClose: () => void;
}) {
  const t = useT();
  const cost = useStarCost("learn"); // 开新的一轮花几颗 (按钮上标出来)
  const locale = useLocale();
  const [detail, setDetail] = useState<LearnSectionDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const requestRef = useRef(0);
  const [shown, setShown] = useState<string | null>(null);

  const index = doc.sections.findIndex((s) => s.id === sectionId);
  const section = index >= 0 ? doc.sections[index] : null;

  useEffect(() => {
    if (!sectionId) return;
    const request = ++requestRef.current;
    setDetail(null);
    setShown(null);
    setError(null);
    getLearnSection(kbId, sectionId)
      .then((d) => request === requestRef.current && setDetail(d))
      .catch((e) => request === requestRef.current && setError(errorText(e, t)));
  }, [kbId, sectionId, t]);

  if (!section) return <Sheet open={false} onClose={onClose}>{null}</Sheet>;
  const open = unfinishedAt(unfinished, doc.id, section.id);

  function practice() {
    onClose();
    if (open) router.push({ pathname: "/practice", params: { round: open.roundId, title: section!.title } });
    else router.push({ pathname: "/practice", params: { kb: kbId, level: "section", doc: doc.id, section: section!.id, state: section!.state, title: section!.title } });
  }

  return (
    <Sheet open onClose={onClose} tall>
      <ScrollView contentContainerStyle={{ paddingBottom: 90 }} showsVerticalScrollIndicator={false}>
        <Tile color="lilac" padding={18} style={{ marginTop: space[3] }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space[2] }}>
            <Text numberOfLines={1} style={{ flexShrink: 1, fontFamily: font.mono, ...typo[13], color: alpha(onTile.ink, alphas[60]) }}>
              {`${sectionNumber(index)} / ${sectionNumber(doc.sections.length - 1)} · ${doc.title}`}
            </Text>
            {section.state !== "new" && <StatePill state={section.state} />}
          </View>
          <T variant="display" numberOfLines={3} style={{ marginTop: space[2], ...typo[26] }}>{section.title}</T>
          {detail && (
            <T variant="small" color={alpha(onTile.ink, alphas[75])} style={{ marginTop: space[1] }}>
              {stateReason(section.state, detail.past, t.learn.drawer.reason, (iso) => formatMonthDay(iso, locale))}
            </T>
          )}
        </Tile>

        <T variant="heading" style={{ marginTop: space[5], marginBottom: space[2] }}>{t.learn.drawer.pastQuestions}</T>
        {/* 答过的题是后取的: 取到了换成列表 (淡入), 每一题依次进场 */}
        {error ? (
          <Swap id="error"><T variant="small" color={ui.danger}>{error}</T></Swap>
        ) : !detail ? (
          <ActivityIndicator color={ui.brand} style={{ marginTop: space[2] }} />
        ) : detail.past.length === 0 ? (
          <Swap id="empty"><T variant="small" style={{ ...typo[13] }}>{t.learn.drawer.noPast}</T></Swap>
        ) : (
          <View style={{ ...listCard, overflow: "hidden" }}>
            {detail.past.map((p, i) => {
              const key = p.round_id + p.prompt;
              const expanded = shown === key;
              return (
                <Item key={key} index={i}>
                  {i > 0 && <Divider inset={space[3]} />}
                  {/* 点一题展开当时的讲解和出处 (和网页章节抽屉一样), 再点收起; 一次只开一题 */}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ expanded }}
                    onPress={() => setShown(expanded ? null : key)}
                    style={({ pressed }) => ({ flexDirection: "row", gap: space[3], paddingVertical: space[3], paddingHorizontal: space[3], backgroundColor: pressed ? ui.brandWash : "transparent" })}
                  >
                    <ResultMark right={p.right} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <T variant="body" style={{ ...typo[15] }}>{p.prompt}</T>
                      <T variant="small" style={{ marginTop: space[0.5], ...typo[12] }}>
                        {`${t.learn.modes[modeOfKind[p.kind]].label} · ${formatMonthDay(p.answered_at, locale)}`}
                      </T>
                    </View>
                    <Feather name={expanded ? "chevron-up" : "chevron-down"} size={iconSize[16]} color={ui.soft} style={{ marginTop: space[0.5] }} />
                  </Pressable>
                  <Reveal show={expanded} style={{ paddingHorizontal: space[3], paddingBottom: space[4], gap: space[3] }}>
                    <CitedText text={p.explanation} size={13} />
                    {p.sources.map((src, j) => (
                      <SourceQuote key={src.name + j} index={j + 1} source={src} />
                    ))}
                  </Reveal>
                </Item>
              );
            })}
          </View>
        )}
      </ScrollView>
      <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, paddingTop: space[2], backgroundColor: ui.paper, borderRadius: radius.md }}>
        {/* 没做完的一轮:「继续 · 2/10」; 这一节做完过一轮:「再练一次」; 否则「练习这一节」(规则同网页, @askfolio/core/learn) */}
        <Button
          label={open ? continueLabel(t.learn, open) : againLabel(t.learn, section.state, t.learn.drawer.practice)}
          height={52}
          icon={!open && cost !== null ? <StarCost n={cost} color={ui.onFill} /> : undefined}
          onPress={practice}
        />
      </View>
    </Sheet>
  );
}
