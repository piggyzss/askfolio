/**
 * 开屏 (设计稿定下来的): 网页弹窗的光晕铺满整屏, 中间一个白色玻璃圆盘里是网页的 Folio,
 * 周围几颗星和小圆点, 一圈虚线; 下面字标和一句话.
 * App 刚打开、在用存着的刷新令牌确认登录状态时显示 (见 app/_layout.tsx), 最少停留一小会儿, 不会一闪而过.
 */

import { useEffect, useRef } from "react";
import { Animated, Easing, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { Art, folio } from "@/art/art";
import { useT } from "@/i18n";
import { ui } from "@/theme";
import { AuraBackground } from "@/ui/backgrounds";
import { T, Wordmark } from "@/ui/text";

const Sparkle = ({ x, y, r, color }: { x: number; y: number; r: number; color: string }) => (
  <Svg width={r * 2} height={r * 2} viewBox="-1 -1 2 2" style={{ position: "absolute", left: x - r, top: y - r }}>
    <Path d="M0-1C.12-.22.22-.12 1 0 .22.12.12.22 0 1-.12.22-.22.12-1 0-.22-.12-.12-.22 0-1Z" fill={color} />
  </Svg>
);
const Dot = ({ x, y, r, color }: { x: number; y: number; r: number; color: string }) => (
  <View style={{ position: "absolute", left: x - r, top: y - r, width: r * 2, height: r * 2, borderRadius: r, backgroundColor: color }} />
);

export function Splash() {
  const t = useT().mobile.splash;
  const bob = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    // Folio 轻轻上下浮动
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(bob, { toValue: 1, duration: 1400, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(bob, { toValue: 0, duration: 1400, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [bob]);

  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
      <AuraBackground />
      <View style={{ width: 260, height: 260, alignItems: "center", justifyContent: "center", marginTop: -40 }}>
        {/* 外圈虚线 */}
        <View style={{ position: "absolute", inset: -6, borderRadius: 999, borderWidth: 1.5, borderStyle: "dashed", borderColor: "rgba(122,104,227,0.25)" }} />
        {/* 玻璃圆盘: 半透明白 + 白描边 + 上沿高光 + 下沿一圈淡紫 + 柔和投影 */}
        <View
          style={{
            position: "absolute",
            inset: 18,
            borderRadius: 999,
            backgroundColor: "rgba(255,255,255,0.78)",
            borderWidth: 1.5,
            borderColor: "rgba(255,255,255,0.95)",
            boxShadow: "inset 0 2px 1px rgba(255,255,255,0.9), inset 0 -14px 30px rgba(171,159,242,0.14), 0 24px 50px -22px rgba(106,90,214,0.38)",
          }}
        />
        <Sparkle x={30} y={70} r={13} color={ui.art.butter} />
        <Sparkle x={226} y={52} r={9} color={ui.art.coral} />
        <Sparkle x={232} y={196} r={12} color={ui.art.sky} />
        <Dot x={48} y={200} r={4} color={ui.art.mint} />
        <Dot x={210} y={120} r={3} color={ui.art.lilac} />
        <Animated.View style={{ transform: [{ translateY: bob.interpolate({ inputRange: [0, 1], outputRange: [0, -7] }) }] }}>
          <Art name={folio("lilac", "happy")} width={96} />
        </Animated.View>
      </View>
      <View style={{ marginTop: 40, alignItems: "center" }}>
        <Wordmark size={40} />
        <T variant="small" style={{ marginTop: 10, fontSize: 15 }}>{t.tagline}</T>
      </View>
    </View>
  );
}
