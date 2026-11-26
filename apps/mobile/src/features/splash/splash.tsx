/**
 * 开屏 (和介绍页一起定的, 过程见 docs/product/design-log.md):
 * 三张都和介绍页同一套语言 (平涂色块 + 冲出屏幕边缘的大图形, 黄 / 蓝 / 紫), 每次启动随机挑一张:
 *   paper  纸底, 中间 Folio + 字标 + 招呼; 底部一叠黄 / 蓝 / 紫大色块歪着冲出屏幕
 *   card   整块淡紫 (介绍页第 3 页那块), 角上冲出蓝块 / 黄块 / 白星, 中间一张微微歪着的白卡托着 Folio + 字标 + 招呼
 *   split  上色下纸 (和介绍页同一个版式): 上半淡紫 + 一只大 Folio 探出来, 下半纸上是字标和招呼
 * 三张原本是按 330 × 714 的画面画的, 这里按屏幕尺寸换算位置.
 * 启动时显示 (app/_layout.tsx: 读登录状态 + 至少停留一小会儿).
 */

import { useEffect, useRef, useState } from "react";
import { Animated, Easing, useWindowDimensions, View } from "react-native";
import Svg, { Circle, G, Rect } from "react-native-svg";
import { Folio, INTRO_BG, Star } from "@/features/welcome/intro-art";
import { useT } from "@/i18n";
import { alpha, alphas, radius, space, typo, ui } from "@/theme";
import { T, Wordmark } from "@/ui/text";

const A = ui.art;
const VARIANTS = ["paper", "card", "split"] as const;
type Variant = (typeof VARIANTS)[number];

/** 轻轻上下浮 (1.2 秒一个来回) */
function useBob() {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const half = { duration: 1200, easing: Easing.inOut(Easing.sin), useNativeDriver: true };
    const loop = Animated.loop(Animated.sequence([Animated.timing(v, { toValue: 1, ...half }), Animated.timing(v, { toValue: 0, ...half })]));
    loop.start();
    return () => loop.stop();
  }, [v]);
  return v.interpolate({ inputRange: [0, 1], outputRange: [0, -5] });
}

function Greeting() {
  const t = useT().mobile.splash;
  return (
    <T variant="small" color={alpha(ui.ink, alphas[60])} style={{ marginTop: space[4], ...typo[15], textAlign: "center" }}>
      {t.hello}
      {"\n"}
      {t.line}
    </T>
  );
}

/** Folio + 字标并排, Folio 轻轻浮 */
function Logo({ size = 66 }: { size?: number }) {
  const bob = useBob();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space[2] }}>
      <Animated.View style={{ transform: [{ translateY: bob }] }}>
        <Svg width={size} height={size * 1.15} viewBox="0 0 84 96">
          <Folio x={42} y={48} s={1} />
        </Svg>
      </Animated.View>
      <Wordmark size={size * 0.58} />
    </View>
  );
}

function PaperSplash({ width, height }: { width: number; height: number }) {
  return (
    <View style={{ flex: 1, backgroundColor: ui.paper }}>
      <View style={{ position: "absolute", top: height * 0.29, left: 0, right: 0, alignItems: "center" }}>
        <Logo />
        <Greeting />
      </View>
      <Svg style={{ position: "absolute", left: 0, bottom: 0 }} width={width} height={height * 0.39} viewBox="0 0 330 280" preserveAspectRatio="xMidYMax slice">
        <Rect x={-40} y={120} width={240} height={220} rx={30} fill={A.butter} transform="rotate(-10 80 230)" />
        <Rect x={150} y={90} width={240} height={240} rx={30} fill={A.sky} transform="rotate(12 270 210)" />
        <Rect x={40} y={180} width={300} height={200} rx={34} fill={A.lilac} transform="rotate(-5 190 280)" />
        <Star x={290} y={60} r={16} c={A.butter} rot={12} />
        <Star x={40} y={96} r={10} c={A.lilac} />
      </Svg>
    </View>
  );
}

function CardSplash({ width, height }: { width: number; height: number }) {
  return (
    <View style={{ flex: 1, backgroundColor: INTRO_BG[2], justifyContent: "center", paddingHorizontal: width * 0.1 }}>
      <Svg style={{ position: "absolute", left: 0, top: 0 }} width={width} height={height} viewBox="0 0 330 714" preserveAspectRatio="xMidYMid slice">
        <Rect x={190} y={-60} width={200} height={190} rx={30} fill={A.sky} transform="rotate(14 290 35)" />
        <Rect x={-70} y={560} width={220} height={200} rx={30} fill={A.butter} transform="rotate(-12 40 660)" />
        <G transform="translate(268 640)">
          <Circle r={30} fill={A.butter} />
          <Star x={0} y={0} r={18} c="#fff" />
        </G>
        <Star x={54} y={90} r={18} c="#fff" rot={10} />
      </Svg>
      <View style={{ borderRadius: radius.xl, backgroundColor: ui.card, paddingVertical: space[8], alignItems: "center", transform: [{ rotate: "-3deg" }] }}>
        <Logo size={60} />
        <Greeting />
      </View>
    </View>
  );
}

function SplitSplash({ width, height }: { width: number; height: number }) {
  const bob = useBob();
  return (
    <View style={{ flex: 1, backgroundColor: ui.paper }}>
      <Svg width={width} height={height * 0.53} viewBox="0 0 300 345" preserveAspectRatio="xMidYMax slice">
        <Rect x={-200} y={-400} width={700} height={800} fill={INTRO_BG[2]} />
        <Rect x={150} y={60} width={200} height={240} rx={30} fill={A.sky} transform="rotate(14 250 180)" />
        <Rect x={-60} y={200} width={220} height={180} rx={30} fill={A.butter} transform="rotate(-10 50 290)" />
        <Star x={54} y={70} r={18} c="#fff" rot={10} />
        <Star x={250} y={40} r={10} c={A.butter} />
      </Svg>
      {/* 大 Folio 单独一层, 轻轻浮 (画在色块上, 下沿被纸挡住) */}
      <Animated.View style={{ position: "absolute", top: 0, left: 0, transform: [{ translateY: bob }] }} pointerEvents="none">
        <Svg width={width} height={height * 0.53} viewBox="0 0 300 345" preserveAspectRatio="xMidYMax slice">
          <Folio x={150} y={240} s={2.1} rot={-6} />
        </Svg>
      </Animated.View>
      <View style={{ flex: 1, alignItems: "center", paddingTop: height * 0.07, backgroundColor: ui.paper }}>
        <Wordmark size={40} />
        <Greeting />
      </View>
    </View>
  );
}

/** variant 不传就随机挑一张 (每次启动挂载一次, 挑定了就不变) */
export function Splash({ variant }: { variant?: Variant }) {
  const { width, height } = useWindowDimensions();
  const [picked] = useState<Variant>(() => variant ?? VARIANTS[Math.floor(Math.random() * VARIANTS.length)]);
  if (picked === "paper") return <PaperSplash width={width} height={height} />;
  if (picked === "card") return <CardSplash width={width} height={height} />;
  return <SplitSplash width={width} height={height} />;
}
