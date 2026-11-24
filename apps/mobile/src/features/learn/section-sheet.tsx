/**
 * 章节详情 (文档页点一节, 从底部升起; 网页是 features/learn/components/section-drawer.tsx, 同一个接口、同一套文案):
 *   头部      淡紫方块: 「02 / 06 · hooks.md」+ 状态胶囊, 章节名, 一句依据 (上次答对 2 / 3 题 · 11月21日)
 *             头部固定淡紫, 不跟着状态换颜色: 待巩固是粉色, 不拿粉色铺底 (样式规范 12.5), 状态交给胶囊
 *   答过的题   一张白卡, 细线分隔: 对 / 再看看的小图块 + 题目 + 题型 · 哪天; 最新的在前
 *   底部      墨黑「练习这一节」(这一节有没做完的一轮: 「继续 · 2/10」)
 */

import type { LearnSectionDetail } from "@askfolio/core/api";
import { formatMonthDay } from "@askfolio/core/format";
import { type LearnDocument, modeOfKind, ROUND_LENGTH, stateReason, type Unfinished, unfinishedAt } from "@askfolio/core/learn";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, ScrollView, Text, View } from "react-native";
import { getLearnSection } from "@/api/client";
import { errorText } from "@/api/error-text";
import { useLocale, useT } from "@/i18n";
import { alpha, font, radius, ui } from "@/theme";
import { listCard, ResultMark, StatePill, Tile } from "@/ui/blocks";
import { Button } from "@/ui/button";
import { Sheet } from "@/ui/sheet";
import { T } from "@/ui/text";
import { onTile } from "@/ui/on-tile";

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
  const locale = useLocale();
  const [detail, setDetail] = useState<LearnSectionDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const requestRef = useRef(0);

  const index = doc.sections.findIndex((s) => s.id === sectionId);
  const section = index >= 0 ? doc.sections[index] : null;

  useEffect(() => {
    if (!sectionId) return;
    const request = ++requestRef.current;
    setDetail(null);
    setError(null);
    getLearnSection(kbId, sectionId)
      .then((d) => request === requestRef.current && setDetail(d))
      .catch((e) => request === requestRef.current && setError(errorText(e, t)));
  }, [kbId, sectionId, t]);

  if (!section) return <Sheet open={false} onClose={onClose}>{null}</Sheet>;
  const open = unfinishedAt(unfinished, doc.id, section.id);
  const number = (n: number) => String(n).padStart(2, "0");

  function practice() {
    onClose();
    if (open) router.push({ pathname: "/practice", params: { round: open.roundId, title: section!.title } });
    else router.push({ pathname: "/practice", params: { kb: kbId, level: "section", doc: doc.id, section: section!.id, title: section!.title } });
  }

  return (
    <Sheet open onClose={onClose} tall>
      <ScrollView contentContainerStyle={{ paddingBottom: 90 }} showsVerticalScrollIndicator={false}>
        <Tile color="lilac" padding={18} style={{ marginTop: 14 }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
            <Text numberOfLines={1} style={{ flexShrink: 1, fontFamily: font.mono, fontSize: 12.5, color: alpha(onTile.ink, 0.55) }}>
              {`${number(index + 1)} / ${number(doc.sections.length)} · ${doc.title}`}
            </Text>
            {section.state !== "new" && <StatePill state={section.state} />}
          </View>
          <T variant="display" numberOfLines={3} style={{ marginTop: 8, fontSize: 24, lineHeight: 30 }}>{section.title}</T>
          {detail && (
            <T variant="small" color={alpha(onTile.ink, 0.7)} style={{ marginTop: 4 }}>
              {stateReason(section.state, detail.past, t.learn.drawer.reason, (iso) => formatMonthDay(iso, locale))}
            </T>
          )}
        </Tile>

        <T variant="heading" style={{ marginTop: 22, marginBottom: 10 }}>{t.learn.drawer.pastQuestions}</T>
        {error ? (
          <T variant="small" color={ui.danger}>{error}</T>
        ) : !detail ? (
          <ActivityIndicator color={ui.brand} style={{ marginTop: 10 }} />
        ) : detail.past.length === 0 ? (
          <T variant="small" style={{ fontSize: 13.5, lineHeight: 20 }}>{t.learn.drawer.noPast}</T>
        ) : (
          <View style={{ ...listCard, overflow: "hidden" }}>
            {detail.past.map((p, i) => (
              <View key={p.round_id + p.prompt} style={{ flexDirection: "row", gap: 12, paddingVertical: 14, paddingHorizontal: 14 }}>
                {i > 0 && <View style={{ position: "absolute", top: 0, left: 50, right: 14, height: 1, backgroundColor: ui.line }} />}
                <ResultMark right={p.right} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <T variant="body" style={{ fontSize: 14.5, lineHeight: 21 }}>{p.prompt}</T>
                  <T variant="small" style={{ marginTop: 3, fontSize: 11.5 }}>
                    {`${t.learn.modes[modeOfKind[p.kind]].label} · ${formatMonthDay(p.answered_at, locale)}`}
                  </T>
                </View>
              </View>
            ))}
          </View>
        )}
      </ScrollView>
      <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, paddingTop: 10, backgroundColor: ui.paper, borderRadius: radius.md }}>
        <Button label={open ? t.learn.continueAt(open.answered + 1, ROUND_LENGTH) : t.learn.drawer.practice} height={52} onPress={practice} />
      </View>
    </Sheet>
  );
}
