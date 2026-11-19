/**
 * 开屏 (2026-11-19 定稿, 设计稿 apps/mobile/design/splash.png): 结构沿用最早那版 (中间 Folio, 四周点缀, 下面字标),
 * 换成现在的风格, 并让人一眼看出产品做什么:
 *   背景      网页 aura 的光晕, 浅一点 (ui/aura.tsx)
 *   中间      Folio 后面一团白光, 跟着呼吸一大一小; 两圈细白波纹一前一后往外扩散、变淡; Folio 轻轻上下浮
 *   四周      右上 提问气泡 (带出处角标), 左边 回答卡 (带出处), 右下 紫色练习卡; 几颗彩色小星和圆点
 *   下面      字标 + 一句话; 最底下一行等宽小字「Upload · Ask · Practice」
 * App 刚打开、在确认登录状态时显示 (见 app/_layout.tsx), 最少停一小会儿, 不会一闪而过.
 */

import { useEffect, useRef } from "react";
import { Animated, Easing, Text, View } from "react-native";
import Svg, { Defs, Path, RadialGradient, Rect, Stop } from "react-native-svg";
import { Art, folio } from "@/art/art";
import { useT } from "@/i18n";
import { font, shadow, ui } from "@/theme";
import { AuraBackground } from "@/ui/aura";
import { Cite } from "@/ui/paper";
import { T, Wordmark } from "@/ui/text";

const BREATH = 3200;

const Sparkle = ({ x, y, r, color }: { x: number; y: number; r: number; color: string }) => (
  <Svg width={r * 2} height={r * 2} viewBox="-1 -1 2 2" style={{ position: "absolute", left: x - r, top: y - r }}>
    <Path d="M0-1C.12-.22.22-.12 1 0 .22.12.12.22 0 1-.12.22-.22.12-1 0-.22-.12-.12-.22 0-1Z" fill={color} />
  </Svg>
);
const Dot = ({ x, y, r, color }: { x: number; y: number; r: number; color: string }) => (
  <View style={{ position: "absolute", left: x - r, top: y - r, width: r * 2, height: r * 2, borderRadius: r, backgroundColor: color }} />
);

/** 0 → 1 → 0 一直循环 (一呼一吸) */
function useBreath() {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const half = { duration: BREATH / 2, easing: Easing.inOut(Easing.sin), useNativeDriver: true };
    const loop = Animated.loop(Animated.sequence([Animated.timing(v, { toValue: 1, ...half }), Animated.timing(v, { toValue: 0, ...half })]));
    loop.start();
    return () => loop.stop();
  }, [v]);
  return v;
}

/** 一圈波纹: 从 0.85 倍扩到 1.55 倍, 同时变透明; delay 让两圈一前一后 */
function Ripple({ delay }: { delay: number }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(v, { toValue: 1, duration: BREATH, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(v, { toValue: 0, duration: 0, useNativeDriver: true }),
        Animated.delay(BREATH / 2 - delay),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [v, delay]);
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: "absolute",
        left: -90,
        top: -90,
        width: 180,
        height: 180,
        borderRadius: 90,
        borderWidth: 1.5,
        borderColor: "rgba(255,255,255,0.95)",
        opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.9, 0] }),
        transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1.55] }) }],
      }}
    />
  );
}

export function Splash() {
  const t = useT();
  const s = t.mobile.splash;
  const d = t.mobile.welcome.demo;
  const breath = useBreath();
  const card = { position: "absolute", backgroundColor: ui.card, borderWidth: 1, borderColor: ui.line, boxShadow: shadow.card } as const;

  return (
    <View style={{ flex: 1 }}>
      <AuraBackground />
      {/* 舞台: 以这个点为中心摆 Folio 和四周的东西 */}
      <View style={{ position: "absolute", left: "50%", top: "39%", width: 0, height: 0 }}>
        <Ripple delay={0} />
        <Ripple delay={BREATH / 2} />
        {/* 白光: 中间实一点, 往外淡掉, 跟着呼吸一大一小 */}
        <Animated.View style={{ position: "absolute", left: -110, top: -110, width: 220, height: 220, transform: [{ scale: breath.interpolate({ inputRange: [0, 1], outputRange: [1, 1.045] }) }] }}>
          <Svg width={220} height={220}>
            <Defs>
              <RadialGradient id="glow" cx={110} cy={110} r={110} gradientUnits="userSpaceOnUse">
                <Stop offset={0} stopColor="#fff" stopOpacity={0.95} />
                <Stop offset={0.45} stopColor="#fff" stopOpacity={0.55} />
                <Stop offset={0.7} stopColor="#fff" stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Rect width={220} height={220} fill="url(#glow)" />
          </Svg>
        </Animated.View>
        <Animated.View
          style={{
            position: "absolute",
            left: -46,
            top: -58,
            transform: [{ translateY: breath.interpolate({ inputRange: [0, 1], outputRange: [2, -4] }) }, { rotate: "-4deg" }],
          }}
        >
          <Art name={folio("lilac", "happy")} width={92} />
        </Animated.View>

        {/* 右上: 提问 */}
        {/* 外面套一个定宽的框: 舞台是 0 宽的锚点, 不套的话气泡会被挤成一个字一行 */}
        <View style={{ position: "absolute", left: 34, top: -158, width: 220, alignItems: "flex-start" }}>
          <View style={{ backgroundColor: ui.ink, borderRadius: 13, borderBottomRightRadius: 3, paddingVertical: 7, paddingHorizontal: 10, flexDirection: "row", alignItems: "center", transform: [{ rotate: "6deg" }], boxShadow: shadow.card }}>
            <Text style={{ color: "#fff", fontSize: 11.5, fontFamily: font.medium }}>{d.question} </Text>
            <Cite n={1} />
          </View>
        </View>
        {/* 左边: 回答 (带出处) */}
        <View style={[card, { left: -188, top: -84, width: 132, padding: 9, paddingTop: 8, borderRadius: 10, transform: [{ rotate: "-6deg" }] }]}>
          <T variant="eyebrow" style={{ fontSize: 7.5 }}>{s.answerLabel}</T>
          <Text numberOfLines={1} style={{ marginTop: 4, fontSize: 11, fontFamily: font.regular, color: ui.ink }}>
            {d.answer} <Cite n={1} />
          </Text>
          <View style={{ marginTop: 6, paddingTop: 5, borderTopWidth: 1, borderStyle: "dashed", borderColor: ui.line, flexDirection: "row", alignItems: "center", gap: 5 }}>
            <View style={{ width: 7, height: 9, borderRadius: 1.5, backgroundColor: ui.art.lilac }} />
            <Text numberOfLines={1} style={{ fontSize: 9.5, fontFamily: font.regular, color: ui.graphite }}>{s.source}</Text>
          </View>
        </View>
        {/* 右下: 练习 */}
        <View style={{ position: "absolute", left: 74, top: 62, width: 104, padding: 9, borderRadius: 10, backgroundColor: ui.brand, transform: [{ rotate: "7deg" }], boxShadow: shadow.deck }}>
          <T variant="eyebrow" color="rgba(255,255,255,0.75)" style={{ fontSize: 7 }}>{s.practiceLabel}</T>
          <View style={{ marginTop: 5, height: 16, borderRadius: 5, backgroundColor: "#fff", flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 5 }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: "#3fae7a" }} />
            <View style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: "#d9d6de" }} />
          </View>
          <View style={{ marginTop: 5, height: 16, borderRadius: 5, borderWidth: 1, borderColor: "rgba(255,255,255,0.35)", flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 5 }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, borderWidth: 1, borderColor: "rgba(255,255,255,0.6)" }} />
            <View style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: "rgba(255,255,255,0.35)" }} />
          </View>
        </View>

        <Sparkle x={-30} y={-166} r={10} color={ui.art.butter} />
        <Sparkle x={139} y={-33} r={7} color={ui.art.sky} />
        <Sparkle x={-114} y={102} r={6} color={ui.art.peach} />
        <Dot x={-6} y={154} r={3.5} color={ui.art.mint} />
        <Dot x={152} y={-98} r={2.5} color={ui.art.lilac} />
      </View>

      <View style={{ position: "absolute", left: 0, right: 0, top: "62%", alignItems: "center" }}>
        <Wordmark size={40} />
        <T variant="body" color={ui.soft} style={{ marginTop: 8, fontSize: 16 }}>{s.tagline}</T>
      </View>
      <View style={{ position: "absolute", left: 0, right: 0, bottom: 52, flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 10 }}>
        {s.steps.map((step, i) => (
          <View key={step} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            {i > 0 && <View style={{ width: 3, height: 3, borderRadius: 1.5, backgroundColor: "#cfccc5" }} />}
            <T variant="eyebrow" color={ui.soft} style={{ fontSize: 10 }}>{step}</T>
          </View>
        ))}
      </View>
    </View>
  );
}
