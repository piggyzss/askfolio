/**
 * 文档页: 回答「这份文档我学到哪了」(知识库标签上点一份文档进来; 网页是 features/learn/components/home/doc-view.tsx, 同一套规则和文案).
 *   头部      淡紫方块: 知识库名 · 几个章节, 文档名, 进度一句话 (熟悉 1 / 5 个章节 · 待巩固 1 个), 分段进度条, 斜放的大文件图块
 *   下一节    奶油黄方块: 没做完的一轮在这份文档里 → 那一节「继续 · 2/10」; 否则第一个还没熟的节「开始」;
 *             都熟了 → 「这份文档你已经很熟了」. 旁边「练习整份文档」
 *   章节      一张白卡, 按文档顺序编号: 编号放进状态色的小方块 (没开始是纸色), 名字 + 一行状态; 点一节看章节详情
 *             (features/learn/section-sheet.tsx, 从底部升起, 那里开练这一节)
 * 学习数据来自学习模块 (features/learn/store.ts, 和学习标签共用一份); 文件名来自知识库模块的数据.
 */

import { againLabel, continueLabel, nextSection, progressText, sectionNumber } from "@askfolio/core/learn";
import { Feather } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Art } from "@/art/art";
import { SectionSheet } from "@/features/learn/section-sheet";
import { useLearnLibrary } from "@/features/learn/store";
import { useLibraryData } from "@/features/libraries/store";
import { useT } from "@/i18n";
import { alpha, alphas, font, iconSize, mix, radius, space, typo, ui } from "@/theme";
import { FileTile, listCard, Tile } from "@/ui/blocks";
import { useStarCost } from "@/features/stars/store";
import { StarCost } from "@/ui/star";
import { Button } from "@/ui/button";
import { Segments } from "@/ui/marks";
import { RoundButton } from "@/ui/round-button";
import { Screen } from "@/ui/screen";
import { Item } from "@/ui/motion";
import { T } from "@/ui/text";
import { onTile } from "@/ui/on-tile";
import { Divider } from "@/ui/divider";

export default function DocumentPage() {
  const t = useT();
  const v = t.learn.docView;
  const { id, kb: kbId } = useLocalSearchParams<{ id: string; kb: string }>();
  const libs = useLibraryData();
  const files = libs.items?.find((x) => x.kb.id === kbId);
  const ready = files?.documents.filter((d) => d.status === "ready").length ?? 0;
  const learn = useLearnLibrary(files?.kb, ready);
  const library = learn.library;
  const doc = library?.documents.find((d) => d.id === id);
  const filename = files?.documents.find((d) => d.id === id)?.filename ?? doc?.title ?? "";
  const refreshing = libs.refreshing;
  const refresh = async () => {
    await Promise.all([libs.refresh(), learn.refresh()]);
  };
  const [openSection, setOpenSection] = useState<string | null>(null);
  const cost = useStarCost("learn"); // 开新的一轮花几颗 (按钮上标出来)

  if (!library || !doc) {
    return (
      <Screen>
        <RoundButton icon="chevron-left" label={t.ui.back} />
      </Screen>
    );
  }
  const unfinished = library.unfinished;
  const next = nextSection(doc, unfinished);

  function practiceNext() {
    if (!next) return;
    const title = next.section.title;
    if (next.resume && unfinished) router.push({ pathname: "/practice", params: { round: unfinished.roundId, title } });
    else router.push({ pathname: "/practice", params: { kb: kbId, level: "section", doc: doc!.id, section: next.section.id, state: next.section.state, title } });
  }
  const practiceWhole = () => router.push({ pathname: "/practice", params: { kb: kbId, level: "document", doc: doc.id, title: doc.title } });

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <RoundButton icon="chevron-left" label={t.ui.back} />

      <Tile color="lilac" padding={20} style={{ marginTop: space[4] }}>
        <T variant="eyebrow" numberOfLines={1} color={alpha(onTile.ink, alphas[60])} style={{ textTransform: "none", marginRight: 90 }}>
          {t.mobile.doc.eyebrow(library.kb.name, doc.sections.length)}
        </T>
        <T variant="display" numberOfLines={2} style={{ marginTop: space[2], marginRight: 90, ...typo[30] }}>{doc.title}</T>
        <T variant="small" color={alpha(onTile.ink, alphas[60])} style={{ marginTop: space[1], marginRight: 90 }}>{progressText(doc.sections, t.learn.progress)}</T>
        <View style={{ marginTop: space[4], marginRight: 96 }}>
          <Segments states={doc.sections.map((s) => s.state)} height={8} />
        </View>
        <View style={{ position: "absolute", right: 18, top: 18, transform: [{ rotate: "8deg" }] }} pointerEvents="none">
          <FileTile name={filename} size={72} />
        </View>
      </Tile>

      <Tile color="butter" padding={18} style={{ marginTop: space[3] }}>
        {next ? (
          <>
            <T variant="eyebrow" color={alpha(onTile.ink, alphas[60])} style={{ textTransform: "none" }}>
              {`${next.resume ? v.unfinished : v.nextUp} · ${sectionNumber(doc.sections.indexOf(next.section))}`}
            </T>
            <T variant="body" numberOfLines={2} style={{ marginTop: space[1.5], marginRight: 70, ...typo[18], fontFamily: font.medium }}>{next.section.title}</T>
          </>
        ) : (
          <>
            <T variant="body" style={{ marginRight: 70, ...typo[18], fontFamily: font.medium }}>{v.caughtUpTitle}</T>
            <T variant="small" color={alpha(onTile.ink, alphas[60])} style={{ marginTop: space[1], marginRight: 70 }}>{v.caughtUpDetail}</T>
          </>
        )}
        <View style={{ marginTop: space[3], flexDirection: "row", alignItems: "center", gap: space[4] }}>
          {next ? (
            <Button
              label={next.resume && unfinished ? continueLabel(t.learn, unfinished) : againLabel(t.learn, next.section.state, v.start)}
              height={40}
              icon={!(next.resume && unfinished) && cost !== null ? <StarCost n={cost} color={onTile.onFill} /> : <Feather name="arrow-right" size={iconSize[14]} color={onTile.onFill} />}
              onPress={practiceNext}
            />
          ) : (
            <Button label={v.practiceWhole} height={40} icon={cost !== null ? <StarCost n={cost} color={onTile.onFill} /> : undefined} onPress={practiceWhole} />
          )}
          {next && (
            <Pressable accessibilityRole="button" onPress={practiceWhole} hitSlop={8}>
              <T variant="small" color={onTile.ink} style={{ ...typo[13] }}>{v.practiceWhole}</T>
            </Pressable>
          )}
        </View>
        <View style={{ position: "absolute", right: 14, bottom: 10 }} pointerEvents="none">
          <Art name="folio_butter_happy" width={62} />
        </View>
      </Tile>

      <T variant="heading" style={{ marginTop: space[6], marginBottom: space[2] }}>{v.sections}</T>
      <View style={{ ...listCard, overflow: "hidden" }}>
        {doc.sections.map((s, i) => (
          <Item key={s.id} index={i}>
          <Pressable
            accessibilityRole="button"
            onPress={() => setOpenSection(s.id)}
            style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: space[3], paddingVertical: space[3], paddingHorizontal: space[3], backgroundColor: pressed ? ui.brandWash : "transparent" })}
          >
            {/* 分隔线从编号方块下面开始 (左右和内容对齐) */}
            {i > 0 && <Divider inset={space[3]} />}
            {/* 编号方块: 状态色混进浅色的纸里 (两种模式一样的粉彩, 字用浅色模式的墨色, 见 ui/on-tile.tsx); 没开始是页面的纸色 */}
            <View style={{ width: 32, height: 32, borderRadius: radius.sm, backgroundColor: s.state === "new" ? ui.paper : mix(ui.state[s.state], onTile.paper, 0.45), alignItems: "center", justifyContent: "center" }}>
              <Text style={{ fontFamily: font.mono, ...typo[12], color: s.state === "new" ? ui.soft : onTile.ink }}>{sectionNumber(i)}</Text>
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <T variant="body" numberOfLines={1} style={{ fontFamily: font.medium, ...typo[15] }}>{s.title}</T>
              <T variant="small" style={{ ...typo[12], marginTop: space[0.5] }}>{s.state === "new" ? t.learn.drawer.reason.new : t.learn.states[s.state]}</T>
            </View>
            <Feather name="chevron-right" size={iconSize[16]} color={ui.soft} />
          </Pressable>
          </Item>
        ))}
      </View>

      <SectionSheet kbId={kbId} doc={doc} sectionId={openSection} unfinished={unfinished} onClose={() => setOpenSection(null)} />
    </Screen>
  );
}
