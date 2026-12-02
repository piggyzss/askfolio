/**
 * 学习页的「学习进度」: 当前知识库里每份文档一行, 点进去是这份文档的学习页 (app/learn-doc/[id].tsx: 下一节 + 章节目录).
 * 放在「下一节」大方块和提问 / 学习报告那几块下面 (「下一节」仍然是首屏的主角).
 * 设计稿挑的是「进度圆环 + 右边的数字」(2026-11-25, 过程见 docs/product/design-log.md):
 *   一张白卡, 每份一行 (细线隔开):
 *     左边   进度圆环, 里面是 Folio. 圆环和 Folio 的颜色、表情都跟着这份文档的状态 (没开始淡紫平静 / 在学天蓝开心 /
 *            熟了薄荷绿开心 / 已掌握黄色惊喜); 圆环不用品牌深紫 (作者觉得太深), 用状态色
 *     中间   标题; 下面状态胶囊 (没开始的不显示) +「下一节 · 某某」(都熟了写「都练熟了」)
 *     右边   等宽大数字「2/6」(掌握了几节 / 一共几节)
 *   顺序: 最该练的在前 (@askfolio/core/learn 的 practiceOrder: 在学 → 没开始 → 熟了 → 已掌握)
 *   超过 5 份: 先显示前 5 份, 下面灰字「显示全部 n 份」, 点了原地展开, 展开后是「收起」
 * 知识库标签里点文档是看资料 (文档详情), 这里点是练习: 知识库管资料, 学习管练习.
 */

import { documentState, isKnown, type LearnDocument, practiceOrder, type SectionState } from "@askfolio/core/learn";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { Art, type ArtName } from "@/art/art";
import { useT } from "@/i18n";
import { font, pressedOpacity, space, typo, ui } from "@/theme";
import { listCard, StatePill } from "@/ui/blocks";
import { Button } from "@/ui/button";
import { Item, Layout } from "@/ui/motion";
import { T } from "@/ui/text";
import { Divider } from "@/ui/divider";

const FIRST = 5;
const RING = 56;
const STROKE = 4;

/** 文档状态 → Folio 的颜色和表情 (和学习页别处的 Folio 一样的对应) */
const FACE: Record<SectionState, ArtName> = {
  new: "folio_lilac_calm",
  learning: "folio_sky_happy",
  review: "folio_peach_sad",
  familiar: "folio_mint_happy",
  star: "folio_butter_wow",
};

function Ring({ pct, color, children }: { pct: number; color: string; children: React.ReactNode }) {
  const r = (RING - STROKE) / 2;
  const c = 2 * Math.PI * r;
  return (
    <View style={{ width: RING, height: RING, alignItems: "center", justifyContent: "center" }}>
      <Svg width={RING} height={RING} style={{ position: "absolute" }}>
        <Circle cx={RING / 2} cy={RING / 2} r={r} stroke={ui.track} strokeWidth={STROKE} fill="none" />
        {pct > 0 && (
          <Circle
            cx={RING / 2}
            cy={RING / 2}
            r={r}
            stroke={color}
            strokeWidth={STROKE}
            fill="none"
            strokeDasharray={`${c * pct} ${c}`}
            strokeLinecap="round"
            transform={`rotate(-90 ${RING / 2} ${RING / 2})`}
          />
        )}
      </Svg>
      {children}
    </View>
  );
}

export function LearnDocuments({ docs, kbId }: { docs: LearnDocument[]; kbId: string }) {
  const t = useT().mobile.learnDocs;
  const [all, setAll] = useState(false);
  const ordered = practiceOrder(docs.filter((d) => d.sections.length > 0));
  if (!ordered.length) return null;
  const shown = all ? ordered : ordered.slice(0, FIRST);
  return (
    <Layout>
      <T variant="heading" style={{ marginTop: space[6], marginBottom: space[3] }}>{t.title}</T>
      <View style={{ ...listCard, paddingVertical: space[1] }}>
        {shown.map((doc, i) => {
          const state = documentState(doc);
          const known = doc.sections.filter((s) => isKnown(s.state)).length;
          const total = doc.sections.length;
          const next = doc.sections.find((s) => !isKnown(s.state));
          return (
            <Item key={doc.id} index={i}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${doc.title}, ${t.progress(known, total)}`}
                onPress={() => router.push({ pathname: "/learn-doc/[id]", params: { id: doc.id, kb: kbId } })}
                style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: space[3], paddingVertical: space[3], paddingHorizontal: space[3], opacity: pressed ? pressedOpacity : 1 })}
              >
                {i > 0 && <Divider inset={space[3]} />}
                <Ring pct={known / total} color={ui.state[state]}>
                  <Art name={FACE[state]} width={26} />
                </Ring>
                <View style={{ flex: 1, minWidth: 0, gap: space[1] }}>
                  <T variant="body" numberOfLines={1} style={{ fontFamily: font.medium }}>{doc.title}</T>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: space[2] }}>
                    {state !== "new" && <StatePill state={state} />}
                    <T variant="small" numberOfLines={1} style={{ ...typo[13], flexShrink: 1 }}>{next ? t.next(next.title) : t.allKnown}</T>
                  </View>
                </View>
                <Text style={{ fontFamily: font.mono, ...typo[22], color: ui.ink }}>
                  {known}
                  <Text style={{ ...typo[12], color: ui.soft }}>/{total}</Text>
                </Text>
              </Pressable>
            </Item>
          );
        })}
      </View>
      {ordered.length > FIRST && (
        <View style={{ alignItems: "center", marginTop: space[1.5] }}>
          <Button variant="plain" label={all ? t.showLess : t.showAll(ordered.length)} height={40} onPress={() => setAll(!all)} />
        </View>
      )}
    </Layout>
  );
}
