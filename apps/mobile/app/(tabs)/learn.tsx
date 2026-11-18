/**
 * 学习 (首页, 设计稿 v7 定下来的):
 *   左上 模块名「学习」+ 一句状态 (几节没做完 · 几节待巩固), 右上头像
 *   顶部插画 (云, 纸飞机, 一摞书上坐着 Folio)
 *   下一节 (磨砂玻璃卡: Folio 图块 + 章节 + 出处和熟悉度 + 黑色「开始练习」+ 混合练习)
 *   没做完的一轮 (进度环 + 淡紫「继续」)
 *   我的知识库 (横向滑动的小彩卡, 第四张露出一截)
 * 数据来自后端的 Learn 总览, 规则和网页同一套 (@askfolio/core/learn), 见 features/home/use-learn-home.ts.
 * 开始 / 继续一轮在 Day 18 做, 现在点了提示「马上就来」.
 */

import { ROUND_LENGTH } from "@askfolio/core/learn";
import { Feather } from "@expo/vector-icons";
import { Alert, RefreshControl, ScrollView, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Text as SvgText } from "react-native-svg";
import { Art, type FolioColor, type FolioMood, folio } from "@/art/art";
import { useSession } from "@/auth/session";
import { HomeScene } from "@/features/home/scene";
import { type Library, useLearnHome } from "@/features/home/use-learn-home";
import { useT } from "@/i18n";
import { font, shadow, ui } from "@/theme";
import { AppBackground } from "@/ui/backgrounds";
import { Button } from "@/ui/button";
import { Frost } from "@/ui/frost";
import { Gradient } from "@/ui/gradient";
import { T } from "@/ui/text";

// 知识库的颜色按顺序轮着用 (和网页知识库卡片同一组插画色)
const COLORS: FolioColor[] = ["lilac", "peach", "mint", "butter", "sky"];
const TINT: Record<FolioColor, string> = { lilac: "#e9e5fc", peach: "#ffeae2", mint: "#e1f6ea", butter: "#fff4cc", sky: "#e2eefc" };
/** 知识库的状态 → Folio 的表情: 熟了开心惊喜, 在学开心, 待巩固难过, 没开始平静 */
const MOOD: Record<Library["state"], FolioMood> = { star: "wow", familiar: "wow", learning: "happy", review: "sad", new: "calm" };

function Ring({ answered, total }: { answered: number; total: number }) {
  const r = 16, c = 2 * Math.PI * r;
  return (
    <Svg width={38} height={38} viewBox="0 0 40 40">
      <Circle cx={20} cy={20} r={r} fill="none" stroke="#e9f1fc" strokeWidth={4} />
      <Circle cx={20} cy={20} r={r} fill="none" stroke={ui.art.sky} strokeWidth={4} strokeLinecap="round" strokeDasharray={`${(c * answered) / total} ${c}`} transform="rotate(-90 20 20)" />
      <SvgText x={20} y={24} textAnchor="middle" fontSize={11} fill="#2f6fb3" fontFamily={font.regular}>
        {answered}
      </SvgText>
    </Svg>
  );
}

export default function Learn() {
  const t = useT();
  const h = t.mobile.home;
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const session = useSession();
  const { data, error, refreshing, refresh } = useLearnHome();
  const soon = () => Alert.alert(t.mobile.soon);
  const initial = session.status === "signedIn" && session.user.name ? session.user.name.slice(0, 1).toUpperCase() : null;
  const k = width / 390;

  return (
    <View style={{ flex: 1 }}>
      <AppBackground />
      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 110 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={ui.brand} />}
      >
        <HomeScene width={width} />
        <View style={{ paddingTop: insets.top + 12, paddingHorizontal: 24, flexDirection: "row", justifyContent: "space-between" }}>
          <View>
            <T variant="display">{h.title}</T>
            {data && <T variant="small" color="#7d7891" style={{ marginTop: 6, fontSize: 14 }}>{h.status(data.counts.unfinished, data.counts.review, data.counts.fresh)}</T>}
          </View>
          <Frost radius={21} style={{ width: 42, height: 42 }}>
            <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
              {initial ? <Text style={{ fontSize: 15, fontFamily: font.regular, color: ui.brand }}>{initial}</Text> : <Feather name="user" size={18} color={ui.brand} />}
            </View>
          </Frost>
        </View>

        {/* 卡片从插画下沿开始 (设计稿里在 322 / 390 的位置) */}
        <View style={{ marginTop: Math.max(322 * k - insets.top - 12 - 76, 120), paddingHorizontal: 16 }}>
          {error && !data && <T variant="small" style={{ textAlign: "center" }}>{h.loadFailed}</T>}

          {data?.libraries.length === 0 && (
            <Frost radius={28}>
              <View style={{ padding: 20, alignItems: "center", gap: 10 }}>
                <Art name="newFolder" width={150} />
                <T variant="small" style={{ textAlign: "center" }}>{h.noLibraries}</T>
              </View>
            </Frost>
          )}

          {data?.next && (
            <Frost radius={28}>
              <View style={{ padding: 16, paddingBottom: 14 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                  <View style={{ width: 52, height: 52, borderRadius: 16, backgroundColor: "#ecebfa", alignItems: "center", justifyContent: "center" }}>
                    <Art name={folio("lilac", "happy")} width={30} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                      <T variant="tiny" color={ui.brand} style={{ letterSpacing: 0.6, fontFamily: font.regular }}>{h.nextUp}</T>
                      <T variant="tiny" color={ui.soft}>{h.questions(ROUND_LENGTH)}</T>
                    </View>
                    <T variant="title" numberOfLines={1} style={{ marginTop: 3, fontSize: 19 }}>{data.next.section.title}</T>
                    <T variant="small" numberOfLines={1} style={{ marginTop: 1, fontSize: 12 }}>
                      {data.next.library.kb.name} · {data.next.doc.title} · {h.known(data.next.library.known, data.next.library.total)}
                    </T>
                  </View>
                </View>
                <View style={{ marginTop: 14, flexDirection: "row", gap: 10 }}>
                  <Button flex label={h.start} height={48} icon={<Feather name="arrow-right" size={17} color="#fff" />} onPress={soon} />
                  <Button variant="glass" height={48} accessibilityLabel={h.mix} icon={<Feather name="refresh-cw" size={18} color={ui.graphite} />} onPress={soon} />
                </View>
              </View>
            </Frost>
          )}

          {data?.unfinished && (
            <Frost radius={22} style={{ marginTop: 10 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 11, paddingLeft: 14, paddingRight: 12 }}>
                <Ring answered={data.unfinished.unfinished.answered} total={ROUND_LENGTH} />
                <View style={{ flex: 1 }}>
                  <T variant="body" numberOfLines={1} style={{ fontSize: 14.5 }}>{data.unfinished.section?.title ?? data.unfinished.doc?.title ?? data.unfinished.library.kb.name}</T>
                  <T variant="small" style={{ marginTop: 1, fontSize: 12 }}>{h.unfinished(data.unfinished.unfinished.answered + 1, ROUND_LENGTH)}</T>
                </View>
                <Button variant="soft" label={h.continue} height={34} onPress={soon} />
              </View>
            </Frost>
          )}

          {!!data?.libraries.length && (
            <>
              <View style={{ marginTop: 20, flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", paddingHorizontal: 4 }}>
                <T variant="section">{h.myLibraries}</T>
                <T variant="small" color={ui.soft}>{h.all(data.libraries.length)}</T>
              </View>
              {/* 横向滑动: 伸到屏幕右边缘, 下一张露出一截, 提示还能往左滑 */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                snapToInterval={114}
                decelerationRate="fast"
                style={{ marginTop: 10, marginRight: -16 }}
                contentContainerStyle={{ gap: 10, paddingRight: 16 }}
              >
                {data.libraries.map((lib, i) => {
                  const color = COLORS[i % COLORS.length];
                  const percent = lib.total ? Math.round((lib.known / lib.total) * 100) : 0;
                  return (
                    <View
                      key={lib.kb.id}
                      style={{
                        width: 104,
                        height: 104,
                        borderRadius: 22,
                        padding: 12,
                        overflow: "hidden",
                        boxShadow: shadow.soft,
                      }}
                    >
                      <Gradient from="#ffffff" to={TINT[color]} radius={22} />
                      <T variant="body" numberOfLines={1} style={{ fontSize: 13.5 }}>{lib.kb.name}</T>
                      <T variant="tiny" style={{ marginTop: 2 }}>{h.percentKnown(percent)}</T>
                      <View style={{ position: "absolute", right: -4, bottom: -12 }}>
                        <Art name={folio(color, MOOD[lib.state])} width={36} />
                      </View>
                    </View>
                  );
                })}
              </ScrollView>
            </>
          )}
        </View>
      </ScrollView>
    </View>
  );
}
