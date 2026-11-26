/**
 * 欢迎 = 三页介绍 (方案和理由见 docs/product/design-log.md):
 *   上传 → 提问 → 练习, 只靠左右滑翻页. 每页上半屏是整块颜色 (黄 / 蓝 / 紫) 的出血大图 (intro-art.tsx),
 *   下面一行标题 + 一句说明; 底部翻页圆点 + 一个按钮: 前两页白色「跳过」, 最后一页黑色「开始使用」, 都进登录页 (app/login.tsx).
 *   只讲功能, 不放登录按钮 (介绍和登录分开).
 */

import { router } from "expo-router";
import { useState } from "react";
import { type NativeScrollEvent, type NativeSyntheticEvent, ScrollView, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { IntroArt } from "@/features/welcome/intro-art";
import { useT } from "@/i18n";
import { alpha, column, COLUMN_MAX, radius, space, ui } from "@/theme";
import { Button } from "@/ui/button";
import { T } from "@/ui/text";

const LAST = 2;

export default function Welcome() {
  const w = useT().mobile.welcome;
  const insets = useSafeAreaInsets();
  // iPad 上整页是居中的一栏 (theme 的 column): 图和翻页都按一栏的宽度算
  const window = useWindowDimensions();
  const width = Math.min(window.width, COLUMN_MAX);
  const height = window.height;
  const [page, setPage] = useState(0);

  // 滑动中就更新圆点 (过半页算翻过去)
  function onScroll(e: NativeSyntheticEvent<NativeScrollEvent>) {
    setPage(Math.round(e.nativeEvent.contentOffset.x / width));
  }

  // 上半屏的大图 (盖住状态栏那一截): 按画布 300 × 360 的比例给高度, 整张图都露出来; 矮屏幕最多占 55%
  const artHeight = Math.round(Math.min(width * 1.2, height * 0.55));

  return (
    <View style={{ flex: 1, backgroundColor: ui.paper }}>
      <View style={{ flex: 1, ...column }}>
        <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} onScroll={onScroll} scrollEventThrottle={32} style={{ flexGrow: 0 }}>
          {w.slides.map((slide, i) => (
            <View key={slide.title} style={{ width }}>
              <IntroArt page={i as 0 | 1 | 2} width={width} height={artHeight} />
              <View style={{ paddingHorizontal: space[6], paddingTop: space[6], alignItems: "center" }}>
                <T variant="display" numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 23, lineHeight: 30, letterSpacing: -0.4, textAlign: "center" }}>
                  {slide.title}
                </T>
                <T variant="small" color={alpha(ui.ink, 0.6)} style={{ marginTop: space[2], fontSize: 14, lineHeight: 21, textAlign: "center", maxWidth: 330 }}>
                  {slide.sub}
                </T>
              </View>
            </View>
          ))}
        </ScrollView>

        <View style={{ flex: 1, justifyContent: "flex-end", paddingHorizontal: space[5], paddingBottom: insets.bottom + space[6] }}>
          {/* 翻页圆点: 当前页是一小段横条 */}
          <View style={{ flexDirection: "row", gap: space[1.5], justifyContent: "center", marginBottom: space[5] }}>
            {w.slides.map((s, i) => (
              <View key={s.title} style={{ width: i === page ? 20 : 7, height: 7, borderRadius: radius.pill, backgroundColor: i === page ? ui.fill : alpha(ui.ink, 0.15) }} />
            ))}
          </View>
          {page === LAST ? (
            <Button label={w.start} height={54} onPress={() => router.push("/login")} />
          ) : (
            <Button label={w.skip} variant="outline" height={54} onPress={() => router.push("/login")} />
          )}
        </View>
      </View>
    </View>
  );
}
