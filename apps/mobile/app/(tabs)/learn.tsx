/**
 * 学习 (首页, 理由见 docs/product/design-log.md):
 *   头部: 统一的 TabHeader:「学习」+ 一行「晚上好，名字」, 右边知识库胶囊 (三页共用的当前知识库)
 *   下面的紫色大方块、学习报告方块、可以问问, 都只看当前知识库; 蓝色方块是一共几个知识库
 *   紫色大方块: 没做完的那一轮 (第几题) 或者下一节, 黑色「继续 / 开始」, 右下角网页的 LearnArt
 *   黄色方块: 提问; 绿色: 学习报告 (已掌握几节); 蓝色: 几个知识库
 *   可以问问: 当前知识库的建议问题, 点了带进提问页
 *   还没有任何文档 (上手阶段, features/onboarding.ts): 不显示上面这些, 换成引导 (新建知识库 / 去上传)
 * 数据来自四个标签页共用的知识库数据 (features/libraries/store.ts), 规则和网页同一套 (@askfolio/core/learn, features/home/home-model.ts 的 heroFor).
 */

import { ROUND_LENGTH } from "@askfolio/core/learn";
import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import { Text, View } from "react-native";
import { Art } from "@/art/art";
import { displayName, useSession } from "@/auth/session";
import { type HomeHero, heroFor } from "@/features/home/home-model";
import { QuestionTypesButton } from "@/features/learn/question-types";
import { useCurrentLibrary, useSuggestions } from "@/features/libraries/use-current";
import { useT } from "@/i18n";
import { alpha, font } from "@/theme";
import { Chip, Tile, TileArrow, TileFigure, TileText } from "@/ui/blocks";
import { Button } from "@/ui/button";
import { EmptyState } from "@/ui/empty";
import { LibraryPicker } from "@/ui/library-picker";
import { TabHeader } from "@/ui/tab-header";
import { T } from "@/ui/text";
import { Screen } from "@/ui/screen";
import { onTile } from "@/ui/on-tile";

function greetingKey(hour: number) {
  return hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening";
}

/** 紫色大方块: 没做完的那一轮, 或者下一节 */
function Hero({ hero }: { hero: NonNullable<HomeHero> }) {
  const t = useT();
  const h = t.mobile.home;
  const u = hero.kind === "continue" ? hero : null;
  const n = hero.kind === "next" ? hero : null;
  // 从报告开的自适应的一轮: 标题写「按报告练习」, 题数不固定, 不写「第几 / 10」
  const fromReport = u?.unfinished.level === "report";
  const title = u ? (fromReport ? t.learn.scope.fromReport : (u.section?.title ?? u.doc?.title ?? u.library.kb.name)) : n!.section.title;
  const go = () =>
    u
      ? router.push({ pathname: "/practice", params: { round: u.unfinished.roundId, title } })
      : router.push({ pathname: "/practice", params: { kb: n!.library.kb.id, level: "section", doc: n!.doc.id, section: n!.section.id, title } });
  const eyebrow = u
    ? fromReport
      ? h.continueEyebrow(u.library.kb.name)
      : `${h.continueEyebrow(u.doc?.title ?? u.library.kb.name)} · ${u.unfinished.answered + 1} / ${ROUND_LENGTH}`
    : h.nextEyebrow(n!.doc.title);
  return (
    <Tile color="lilac" height={196} padding={20}>
      <T variant="eyebrow" color={alpha(onTile.ink, 0.6)} numberOfLines={1} style={{ textTransform: "none", letterSpacing: 0.2, paddingRight: 120 }}>
        {eyebrow}
      </T>
      <View style={{ marginTop: 8, paddingRight: 130 }}>
        <TileText title={title} big />
      </View>
      <View style={{ position: "absolute", right: -18, bottom: -10 }} pointerEvents="none">
        <Art name="learn" width={190} />
      </View>
      <View style={{ position: "absolute", left: 20, bottom: 20 }}>
        <Button label={u ? h.continue : h.start} height={40} icon={<Feather name="arrow-right" size={15} color={onTile.onFill} />} onPress={go} />
      </View>
      {/* 右上角: 题型设置, 只有图标 (features/learn/question-types.tsx) */}
      <View style={{ position: "absolute", top: 14, right: 14 }}>
        <QuestionTypesButton kbId={hero.library.kb.id} preference={hero.library.preference} />
      </View>
    </Tile>
  );
}

export default function Learn() {
  const t = useT();
  const h = t.mobile.home;
  const session = useSession();
  const { items, error, refreshing, refresh, current: currentData, step } = useCurrentLibrary();

  const name = session.status === "signedIn" ? displayName(session.user, t.common.header.phoneUser) : "";
  // 三页共用的当前知识库: 紫色大方块 / 报告方块 / 可以问问 都只看它
  const current = currentData?.learn ?? null;
  const hero = current ? heroFor(current) : null;
  const suggestions = useSuggestions(current?.kb.id);

  return (
    <Screen tab refreshing={refreshing} onRefresh={refresh}>
      <TabHeader
        title={h.title}
        sub={`${h.greeting[greetingKey(new Date().getHours())]}${name}`.replace(/[,，]\s*$/, "")}
        right={<LibraryPicker libraries={items ?? []} current={current?.kb ?? null} />}
      />

      {error && !items && <T variant="small" style={{ marginTop: 30, textAlign: "center" }}>{h.loadFailed}</T>}

      {/* 上手阶段 (还没有任何文档) 才出引导: 没有知识库 → 新建; 有知识库没文件 → 去知识库页上传 */}
      {step === 0 && (
        <EmptyState art="learn" title={t.mobile.empty.learn.title} body={t.mobile.empty.learn.body} action={h.createFirst} onAction={() => router.push("/new-library")} step={0} />
      )}
      {step === 1 && (
        <EmptyState art="upload" title={t.mobile.empty.files.title} body={t.mobile.empty.files.body} action={t.mobile.empty.upload} onAction={() => router.navigate("/library")} step={1} />
      )}

      {items && current && step === null && (
        <View style={{ marginTop: 22, gap: 12 }}>
          {hero && <Hero hero={hero} />}
          <View style={{ flexDirection: "row", gap: 12 }}>
            <Tile color="butter" height={176} padding={16} style={{ flex: 1 }} onPress={() => router.navigate("/ask")}>
              <TileText title={h.askTile.title} sub={h.askTile.sub} />
              <View style={{ position: "absolute", right: -12, bottom: -10 }} pointerEvents="none">
                <Art name="ask" width={140} />
              </View>
            </Tile>
            <View style={{ flex: 1, gap: 12 }}>
              <Tile
                color="mint"
                height={82}
                padding={15}
                onPress={() => current && router.push({ pathname: "/report", params: { kb: current.kb.id, title: current.kb.name } })}
              >
                {/* 标题在上 (说明这块是什么) + 右上角小箭头 (说明能点), 下面是掌握了几节 */}
                <T variant="body" style={{ fontFamily: font.medium, fontSize: 15 }}>{t.learn.report.open}</T>
                <Text style={{ marginTop: 4, fontSize: 22, fontFamily: font.mono, color: onTile.ink }}>
                  {current?.known ?? 0}
                  <Text style={{ fontSize: 13, color: alpha(onTile.ink, 0.5) }}>{h.reportUnit(current?.total ?? 0)}</Text>
                </Text>
                <TileArrow />
              </Tile>
              <Tile color="sky" height={82} padding={15} onPress={() => router.navigate("/library")}>
                <TileFigure value={items?.length ?? 0} label={h.librariesTile(items?.length ?? 0)} />
              </Tile>
            </View>
          </View>
        </View>
      )}

      {suggestions.length > 0 && (
        <>
          <T variant="heading" style={{ marginTop: 26, marginBottom: 12 }}>{h.tryAsking}</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {suggestions.map((q) => (
              <Chip key={q} label={q} onPress={() => router.navigate({ pathname: "/ask", params: { ask: q } })} />
            ))}
          </View>
        </>
      )}
    </Screen>
  );
}
