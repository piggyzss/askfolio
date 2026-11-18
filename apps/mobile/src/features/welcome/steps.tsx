/**
 * 欢迎页的三步: 上传 → 提问 → 做题 (和网页首页 "怎么用" 同一套插画和结构).
 *
 * 一次只有一步在动 (设计稿定下来的, 见 docs/log/day17.md): 一个循环 10.5 秒
 *   0–3 秒    第 1 步亮起, 浮起一点, 插画里的零件做网页悬停时的动作 (纸从文件夹里抽出来)
 *   3–6 秒    第 1 步停住, 编号变成勾; 连接线描实; 第 2 步亮起 (Folio 跳两下, 眼睛睁大, 嘴放大)
 *   6–9 秒    同样接到第 3 步 (题卡抽出来)
 *   9–10.5 秒 三步都完成, 停一下, 从头再来
 * 没轮到的淡着 (透明度 .45). 用 React Native 自带的 Animated, 一根时间轴, 每个元素按它算自己的状态.
 */

import { useEffect, useRef } from "react";
import { Animated, Easing, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { Art, type ArtName } from "@/art/art";
import { useT } from "@/i18n";
import { font, shadow, ui } from "@/theme";
import { T } from "@/ui/text";

const LOOP = 10500;
const AnimatedPath = Animated.createAnimatedComponent(Path);

// 每一步亮起 / 停下的时刻 (占一个循环的比例), 和网页设计稿的关键帧一样
const START = [0.03, 0.32, 0.61];
const END = [0.28, 0.57, 0.86];
const RESET = 0.96;

// 每一步插画的零件怎么动 (0 = 原位, 1 = 网页悬停时的位置)
const ART_MOTION: { name: ArtName; at: (s: number) => { input: number[]; output: number[] } }[] = [
  // 上传: 纸抽出来, 回弹一下, 停一会儿, 落回去
  { name: "upload", at: (s) => ({ input: [s, s + 0.03, s + 0.07, s + 0.1, s + 0.19, s + 0.23], output: [0, 1, 0.6, 1, 1, 0] }) },
  // 提问: Folio 跳两下
  { name: "ask", at: (s) => ({ input: [s, s + 0.03, s + 0.06, s + 0.11, s + 0.14, s + 0.17], output: [0, 1, 0, 0, 1, 0] }) },
  // 做题: 题卡抽出来, 停一会儿, 放回去
  { name: "learn", at: (s) => ({ input: [s, s + 0.03, s + 0.14, s + 0.18], output: [0, 1, 1, 0] }) },
];

// 卡片位置: 按 390 宽的设计稿排, 屏幕宽度不同时等比缩放. 斜着错开: 左, 右, 左
const CARDS = [
  { left: 16, top: 0 },
  { left: 112, top: 132 },
  { left: 16, top: 264 },
];
const LINES = ["M150 98 C150 120 190 118 214 132", "M244 230 C244 252 200 250 176 264"];

/** 一根时间轴上的区间: 落在 [from, to] 之外时保持两头的值 */
const ramp = (t: Animated.Value, input: number[], output: number[]) =>
  t.interpolate({ inputRange: [0, ...input, 1], outputRange: [output[0], ...output, output[output.length - 1]] });

function Badge({ t, i }: { t: Animated.Value; i: number }) {
  const s = START[i], e = END[i];
  // 三层叠着: 没轮到 (灰) / 进行中 (紫) / 做完 (绿勾), 按时间显示其中一层
  const active = ramp(t, [s - 0.001, s, e - 0.001, e], [0, 1, 1, 0]);
  const done = ramp(t, [e - 0.001, e, RESET - 0.001, RESET], [0, 1, 1, 0]);
  const layer = { position: "absolute" as const, inset: 0, borderRadius: 11, alignItems: "center" as const, justifyContent: "center" as const };
  return (
    <View style={{ width: 22, height: 22 }}>
      <View style={[layer, { backgroundColor: "#fff", borderWidth: 1, borderColor: "#e2e1e7" }]}>
        <Text style={{ fontSize: 10.5, fontFamily: font.regular, color: "#9a97a3" }}>0{i + 1}</Text>
      </View>
      <Animated.View style={[layer, { backgroundColor: ui.brand, opacity: active }]}>
        <Text style={{ fontSize: 10.5, fontFamily: font.regular, color: "#fff" }}>0{i + 1}</Text>
      </Animated.View>
      <Animated.View style={[layer, { backgroundColor: "#e6f5ec", opacity: done }]}>
        <Text style={{ fontSize: 11, color: ui.ok }}>✓</Text>
      </Animated.View>
    </View>
  );
}

export function WelcomeSteps({ width }: { width: number }) {
  const t = useT().mobile.welcome;
  const time = useRef(new Animated.Value(0)).current;
  const k = width / 390;

  useEffect(() => {
    const loop = Animated.loop(Animated.timing(time, { toValue: 1, duration: LOOP, easing: Easing.linear, useNativeDriver: false }));
    loop.start();
    return () => loop.stop();
  }, [time]);

  return (
    <View style={{ width, height: 380 * k }}>
      {/* 连接三步的虚线 (和网页「怎么用」一样), 走到哪一段, 哪一段描实 */}
      <Svg width={width} height={380 * k} viewBox="0 0 390 380" style={{ position: "absolute" }}>
        {LINES.map((d, i) => (
          <Path key={`dash${i}`} d={d} fill="none" stroke="#d9d8df" strokeWidth={1.6} strokeDasharray="3 6" strokeLinecap="round" />
        ))}
        {LINES.map((d, i) => (
          <AnimatedPath
            key={`flow${i}`}
            d={d}
            fill="none"
            stroke="#b9b0ee"
            strokeWidth={1.6}
            strokeLinecap="round"
            strokeDasharray="140"
            strokeDashoffset={ramp(time, [END[i] - 0.02, START[i + 1], RESET - 0.001, RESET], [140, 0, 0, 140])}
          />
        ))}
      </Svg>

      {t.steps.map((step, i) => {
        const s = START[i], e = END[i];
        const opacity = ramp(time, [s - 0.01, s, RESET - 0.001, RESET], [0.45, 1, 1, 0.45]);
        const lift = ramp(time, [s, s + 0.02, e, e + 0.03], [0, -4, -4, 0]);
        const glow = ramp(time, [s, s + 0.02, e, e + 0.03], [0, 1, 1, 0]);
        const motion = ART_MOTION[i].at(s);
        return (
          <Animated.View
            key={step.name}
            style={{ position: "absolute", left: CARDS[i].left * k, top: CARDS[i].top * k, width: 262 * k, opacity, transform: [{ translateY: lift }] }}
          >
            {/* 进行中的那一步: 白底更实, 阴影更深 (叠一层, 用透明度切换) */}
            <View style={{ borderRadius: 24, backgroundColor: "rgba(255,255,255,0.72)", borderWidth: 1, borderColor: "rgba(255,255,255,0.95)", boxShadow: shadow.soft }}>
              <Animated.View
                style={{ position: "absolute", inset: -1, borderRadius: 24, backgroundColor: "#ffffff", opacity: glow, boxShadow: "0 18px 36px -18px rgba(20,20,30,0.28)" }}
              />
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 10, paddingLeft: 8, paddingRight: 14 }}>
                <Art name={ART_MOTION[i].name} width={104 * k} active={ramp(time, motion.input, motion.output)} />
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <Badge t={time} i={i} />
                    <T variant="section" style={{ fontSize: 15 }}>{step.name}</T>
                  </View>
                  <T variant="small" style={{ marginTop: 3, fontSize: 12 }}>{step.desc}</T>
                </View>
              </View>
            </View>
          </Animated.View>
        );
      })}
    </View>
  );
}
