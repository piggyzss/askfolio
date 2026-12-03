/**
 * 学习 (首页, 理由见 docs/product/design-log.md):
 *   当前知识库还是空的: 最上面一块「还是空的」+ 上传文件 / 拍照上传 (features/libraries/empty-prompt.tsx, 提问页同一块)
 *   方块下面: 「学习进度」, 每份一行, 点进去练这份文档 (features/learn/documents-list.tsx)
 *   头部: 统一的 TabHeader: 标题就是模块名「学习」(和其他标签一样; 以前是「晚上好，名字」, 2026-11-26 去掉), 下面一行当前知识库 (点了切换), 右上角扫码
 *   下面的紫色大方块、学习报告方块、学习进度, 都只看当前知识库; 蓝色方块是「更多练法」(现在里面只有知识点图谱)
 *   紫色大方块: 有到期的复习卡片时先复习 (「复习 12 张 · 去复习」, 下一节退到方块下面一行小字, 2026-12-02 定稿 A2, app/review.tsx);
 *              否则没做完的那一轮 (第几题) 或者下一节, 黑色「继续 / 开始」, 右下角网页的 LearnArt
 *   黄色方块: 提问; 绿色: 学习报告 (已掌握几节); 蓝色: 更多练法 (点了进 app/more.tsx)
 *   还没有任何文档 (上手阶段, @askfolio/core/documents 的 onboardingStep): 不显示上面这些, 换成引导 (新建知识库 / 去上传)
 * 数据分两份: 有哪些知识库、当前是哪个, 来自几个标签页共用的知识库数据 (features/libraries/use-current.ts);
 * 学习总览 (下一节、掌握几节、每份文档的进度) 是学习模块自己取的 (features/learn/store.ts). 规则和网页同一套 (@askfolio/core/learn, features/home/home-model.ts 的 heroFor).
 */

import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { Art } from "@/art/art";
import { againLabel, type LearnHero, reviewDueFor } from "@askfolio/core/learn";
import { getToday } from "@/api/client";
import { useLoad } from "@/api/use-load";
import { type HomeHero, heroFor } from "@/features/home/home-model";
import { QuestionTypesButton } from "@/features/learn/question-types";
import { useLearnLibrary } from "@/features/learn/store";
import { useCurrentLibrary } from "@/features/libraries/use-current";
import { useT } from "@/i18n";
import { alpha, alphas, font, iconSize, radius, space, typo, ui } from "@/theme";
import { Tile, TileArrow, TileText } from "@/ui/blocks";
import { useStarCost } from "@/features/stars/store";
import { StarCost } from "@/ui/star";
import { Button } from "@/ui/button";
import { EmptyState } from "@/ui/empty";
import { LibraryPicker } from "@/ui/library-picker";
import { LearnDocuments } from "@/features/learn/documents-list";
import { EmptyLibraryPrompt } from "@/features/libraries/empty-prompt";
import { Reveal, Swap } from "@/ui/motion";
import { TabHeader } from "@/ui/tab-header";
import { T } from "@/ui/text";
import { Screen } from "@/ui/screen";
import { onTile } from "@/ui/on-tile";

/** 紫色大方块里的大字 (和 TileText big 同一档) */
const BIG = { ...typo[26], fontFamily: font.regular, letterSpacing: -0.6 } as const;

/** 紫色大方块: 没做完的那一轮 / 下一节 / 都熟了就混合练习 (规则 @askfolio/core/learn 的 learnHero, 和网页一样) */
function Hero({ hero: { library, hero } }: { hero: NonNullable<HomeHero> }) {
  const t = useT();
  const h = t.mobile.home;
  const u = hero.kind === "resume" ? hero : null;
  // 从报告开的自适应的一轮: 标题写「按报告练习」, 题数不固定, 不写「第几 / 10」
  const fromReport = u?.unfinished.level === "report";
  // 大字两行: 文档名 + 章节名 (一眼看出接着做的是哪份文档的哪一节); 从报告开的一轮没有单一的文档, 写「按报告练习」;
  // 都熟了: 大字「你的文档都已经很熟了」(两行), 方块高度固定, 不再放说明
  const docTitle =
    hero.kind === "resume"
      ? fromReport
        ? t.learn.scope.fromReport
        : (hero.doc?.title ?? library.kb.name)
      : hero.kind === "next"
        ? hero.doc.title
        : t.learn.home.caughtUpTitle;
  const sectionTitle =
    hero.kind === "resume" ? (fromReport ? null : (hero.section?.title ?? null)) : hero.kind === "next" ? hero.section.title : null;
  const title = hero.kind === "caughtUp" ? t.learn.scope.mixed : (sectionTitle ?? docTitle);
  // 开新的一轮要花星星: 按钮上标「4 ★」(接着做不花, 照旧是箭头)
  const cost = useStarCost("learn");
  const go = () =>
    hero.kind === "resume"
      ? router.push({ pathname: "/practice", params: { round: hero.unfinished.roundId, title } })
      : hero.kind === "next"
        ? router.push({ pathname: "/practice", params: { kb: library.kb.id, level: "section", doc: hero.doc.id, section: hero.section.id, state: hero.section.state, title } })
        : router.push({ pathname: "/practice", params: { kb: library.kb.id, level: "mixed", title } });
  const eyebrow = u
    ? fromReport
      ? `${h.continueEyebrow} · ${library.kb.name}`
      : `${h.continueEyebrow} · ${u.unfinished.answered + 1} / ${u.unfinished.total}`
    : hero.kind === "next"
      ? h.nextEyebrow
      : t.learn.home.caughtUp;
  const label = u ? h.continue : hero.kind === "next" ? againLabel(t.learn, hero.section.state, h.start) : t.learn.home.practice;
  return (
    <Tile color="lilac" height={196} padding={20}>
      <T variant="eyebrow" color={alpha(onTile.ink, alphas[60])} numberOfLines={1} style={{ textTransform: "none", letterSpacing: 0.2, paddingRight: 120 }}>
        {eyebrow}
      </T>
      <View style={{ marginTop: space[2], paddingRight: 120 }}>
        <T variant="body" color={onTile.ink} numberOfLines={hero.kind === "caughtUp" ? 2 : 1} style={BIG}>{docTitle}</T>
        {/* 章节名小一档 (字号用 text.tsx 的 section 档, 常规字重), 淡一点: 文档名是主角 */}
        {sectionTitle && <T variant="section" color={alpha(onTile.ink, alphas[60])} numberOfLines={1} style={{ fontFamily: font.regular, marginTop: space[0.5] }}>{sectionTitle}</T>}
      </View>
      <View style={{ position: "absolute", right: -18, bottom: -10 }} pointerEvents="none">
        <Art name="learn" width={190} />
      </View>
      <View style={{ position: "absolute", left: 20, bottom: 20 }}>
        <Button
          label={label}
          height={40}
          icon={!u && cost !== null ? <StarCost n={cost} color={onTile.onFill} /> : <Feather name="arrow-right" size={iconSize[16]} color={onTile.onFill} />}
          onPress={go}
        />
      </View>
      {/* 右上角: 题型设置, 只有图标 (features/learn/question-types.tsx) */}
      <View style={{ position: "absolute", top: 14, right: 14 }}>
        <QuestionTypesButton />
      </View>
    </Tile>
  );
}

/** 紫色大方块 (有到期的复习卡片时): 复习排第一; 下一节退到方块下面一行小字 (点了照样开练) */
function ReviewHero({ kbId, kbName, due, message, next }: { kbId: string; kbName: string; due: { due: number; minutes: number }; message: string | null; next: Extract<LearnHero, { kind: "next" }> | null }) {
  const t = useT();
  const v = t.learn.review.hero;
  return (
    <View>
      <Tile color="lilac" height={196} padding={20}>
        <T variant="eyebrow" color={alpha(onTile.ink, alphas[60])} numberOfLines={1} style={{ textTransform: "none", letterSpacing: 0.2, paddingRight: 120 }}>
          {v.eyebrow(due.minutes)}
        </T>
        <T variant="body" color={onTile.ink} numberOfLines={1} style={{ ...BIG, marginTop: space[2], paddingRight: 120 }}>{v.title(due.due)}</T>
        {message && <T variant="small" color={alpha(onTile.ink, alphas[60])} numberOfLines={2} style={{ marginTop: space[1], marginRight: 140, ...typo[13] }}>{message}</T>}
        <View style={{ position: "absolute", left: 20, bottom: 20 }}>
          <Button label={v.go} height={40} icon={<Feather name="arrow-right" size={iconSize[16]} color={onTile.onFill} />} onPress={() => router.push({ pathname: "/review", params: { kb: kbId, title: kbName } })} />
        </View>
        {/* 右下角两张歪着的题卡: 一张天蓝, 一张紫色写着「?」 */}
        <View pointerEvents="none" style={{ position: "absolute", right: 22, bottom: 30, width: 120, height: 110 }}>
          <View style={{ position: "absolute", left: 0, top: 18, width: 74, height: 92, borderRadius: radius.md, backgroundColor: ui.art.sky, transform: [{ rotate: "-10deg" }] }} />
          <View style={{ position: "absolute", left: 38, top: 0, width: 74, height: 92, borderRadius: radius.md, backgroundColor: ui.flashcard, transform: [{ rotate: "8deg" }], alignItems: "center", justifyContent: "center" }}>
            <Text style={{ ...typo[30], fontFamily: font.medium, color: ui.onFill }}>?</Text>
          </View>
        </View>
      </Tile>
      {next && (
        <Pressable
          accessibilityRole="button"
          hitSlop={6}
          onPress={() => router.push({ pathname: "/practice", params: { kb: kbId, level: "section", doc: next.doc.id, section: next.section.id, state: next.section.state, title: next.section.title } })}
          style={{ marginTop: space[2], marginLeft: space[1] }}
        >
          <T variant="small" style={{ ...typo[13] }}>{`${v.thenNext(next.section.title)} ›`}</T>
        </Pressable>
      )}
    </View>
  );
}

export default function Learn() {
  const t = useT();
  const h = t.mobile.home;
  const libs = useCurrentLibrary();
  const { items, step } = libs;
  const kb = libs.current?.kb ?? null;
  // 已就绪的文档数变了 (新上传的处理好了 / 删了一份) 学习总览就重新取
  const ready = libs.current?.documents.filter((d) => d.status === "ready").length ?? 0;
  const learn = useLearnLibrary(kb, ready);
  const error = libs.error || learn.error;
  const refresh = async () => {
    await Promise.all([libs.refresh(), learn.refresh()]);
  };

  // 三页共用的当前知识库: 紫色大方块 / 报告方块 / 学习进度 都只看它
  const current = learn.library;
  const hero = current ? heroFor(current) : null;
  // 今天要复习几张 (只算当前知识库): 「今天」回到这一页时重新取; 取不到就当没有, 不挡学习
  const today = useLoad(() => getToday().catch(() => null), [], { onFocus: true }).data ?? null;
  const due = current ? reviewDueFor(today, current.kb.id) : null;

  return (
    <Screen tab refreshing={libs.refreshing} onRefresh={refresh}>
      <TabHeader
        title={t.mobile.tabs.learn}
        library={kb ? <LibraryPicker libraries={items ?? []} current={kb} /> : undefined}
      />

      <Reveal show={!!error && !current}>
        <T variant="small" style={{ marginTop: space[8], textAlign: "center" }}>{h.loadFailed}</T>
      </Reveal>

      {/* 上手阶段 (还没有任何文档) 才出引导: 没有知识库 → 新建; 有知识库没文件 → 去知识库页上传 */}
      <Reveal show={step === 0}>
        <EmptyState art="learn" title={t.mobile.empty.learn.title} body={t.mobile.empty.learn.body} action={h.createFirst} onAction={() => router.push("/new-library")} step={0} />
      </Reveal>
      <Reveal show={step === 1}>
        <EmptyState art="upload" title={t.mobile.empty.files.title} body={t.mobile.empty.files.body} action={t.mobile.empty.upload} onAction={() => router.navigate("/library")} step={1} />
      </Reveal>

      {/* 切换知识库: 整块淡入上浮换成新的 (Swap 按知识库 id) */}
      {items && current && step === null && (
        <Swap id={current.kb.id} style={{ marginTop: space[5], gap: space[3] }}>
          {/* 这个知识库还是空的 (别的知识库有文档): 明确地请用户往这里放资料, 按钮直接上传 */}
          {/* 文档数看知识库模块的数据 (刚上传的马上算进去), 不看学习总览 */}
          {kb?.document_count === 0 && <EmptyLibraryPrompt kbId={kb.id} name={kb.name} />}
          {current && due ? (
            <ReviewHero kbId={current.kb.id} kbName={current.kb.name} due={due} message={today?.message ?? null} next={hero?.hero.kind === "next" ? hero.hero : null} />
          ) : (
            hero && <Hero hero={hero} />
          )}
          <View style={{ flexDirection: "row", gap: space[3] }}>
            <Tile color="butter" height={176} padding={16} style={{ flex: 1 }} onPress={() => router.navigate("/ask")}>
              <TileText title={h.askTile.title} sub={h.askTile.sub} />
              <View style={{ position: "absolute", right: -12, bottom: -10 }} pointerEvents="none">
                <Art name="ask" width={140} />
              </View>
            </Tile>
            <View style={{ flex: 1, gap: space[3] }}>
              <Tile
                color="mint"
                height={82}
                padding={15}
                onPress={() => current && router.push({ pathname: "/report", params: { kb: current.kb.id, title: current.kb.name } })}
              >
                {/* 标题在上 (说明这块是什么) + 右上角小箭头 (说明能点), 下面是掌握了几节 */}
                <T variant="body" style={{ fontFamily: font.medium, ...typo[15] }}>{t.learn.report.open}</T>
                <Text style={{ marginTop: space[1], ...typo[22], fontFamily: font.mono, color: onTile.ink }}>
                  {current?.known ?? 0}
                  <Text style={{ ...typo[13], color: alpha(onTile.ink, alphas[45]) }}>{h.reportUnit(current?.total ?? 0)}</Text>
                </Text>
                <TileArrow />
              </Tile>
              {/* 右下角: 正式版是「知识库」方块 (几个知识库, 点了去知识库标签);
                  开发版是「更多练法」(app/more.tsx: 知识点图谱 / 模拟卷 / 编程练习还在打磨, 只在本地调试时放开).
                  设计见 docs/ideas/learn/mobile-more-ways.md */}
              {__DEV__ ? (
              <Tile
                color="sky"
                height={82}
                padding={15}
                onPress={() => current && router.push({ pathname: "/more", params: { kb: current.kb.id, title: current.kb.name } })}
              >
                <T variant="body" style={{ fontFamily: font.medium, ...typo[15] }}>{h.moreTile.title}</T>
                <T variant="small" color={alpha(onTile.ink, alphas[60])} numberOfLines={1} style={{ marginTop: space[1], ...typo[12], marginRight: space[6] }}>{h.moreTile.sub}</T>
                <TileArrow />
              </Tile>
              ) : (
              <Tile color="sky" height={82} padding={15} onPress={() => router.navigate("/library")}>
                <T variant="body" style={{ fontFamily: font.medium, ...typo[15] }}>{h.librariesTitle}</T>
                <Text style={{ marginTop: space[1], ...typo[22], fontFamily: font.mono, color: onTile.ink }}>
                  {items?.length ?? 0}
                  <Text style={{ ...typo[13], color: alpha(onTile.ink, alphas[45]) }}>{h.librariesUnit}</Text>
                </Text>
                <TileArrow />
              </Tile>
              )}
            </View>
          </View>
          {/* 学习进度: 每份点进去练这份 (features/learn/documents-list.tsx) */}
          <LearnDocuments docs={current.documents} kbId={current.kb.id} />
        </Swap>
      )}

    </Screen>
  );
}
