/**
 * 开屏的背景: 网页弹窗的光晕 (globals.css 的 aura) 逆时针转 90 度铺满整屏, 配方照搬 (2026-11-18 那版开屏就是它).
 * 粉在右上, 紫和蓝两大团, 左下一点点黄, 互相交融, 四周淡出成白. 2026-11-19 新开屏要求比原来浅一点: 调到和定稿设计稿看起来一样深 (设计稿是 CSS 画的, 同样的配方在 react-native-svg 里显得更淡, 所以这里的数字比设计稿大).
 * 用 react-native-svg 的径向渐变画 (React Native 的样式没有 radial-gradient).
 */

import { colors } from "@askfolio/tokens";
import { StyleSheet, useWindowDimensions } from "react-native";
import Svg, { Defs, G, Mask, RadialGradient, Rect, Stop } from "react-native-svg";

type Glow = { id: string; color: string; cx: number; cy: number; rx: number; ry: number; stops: [number, number][] };

/** 网页 aura 的一个渐变: 中心是原色, 一半处剩 45%, 边缘透明 */
const WEB_STOPS: [number, number][] = [[0, 1], [0.5, 0.45], [1, 0]];
const L = colors.light;

export function AuraBackground({ opacity = 0.85 }: { opacity?: number }) {
  const { width, height } = useWindowDimensions();
  // 光晕的框比屏幕大 (约 1.76 倍), 中心对齐
  const W = width * 1.76, H = height * 1.76, x0 = (width - W) / 2, y0 = (height - H) / 2;
  // 从下往上画: 蓝, 紫, 粉, 黄
  const glows: Glow[] = [
    { id: "sky", color: L.sky, cx: 0.7, cy: 0.68, rx: 0.8, ry: 0.8, stops: WEB_STOPS },
    { id: "lilac", color: L.lilac, cx: 0.34, cy: 0.32, rx: 0.8, ry: 0.8, stops: WEB_STOPS },
    { id: "pink", color: "#efcdea", cx: 0.78, cy: 0.22, rx: 0.36, ry: 0.32, stops: WEB_STOPS },
    { id: "butter", color: L.butter, cx: 0.22, cy: 0.8, rx: 0.3, ry: 0.24, stops: [[0, 0.75], [0.4, 0.3], [1, 0]] },
  ];
  return (
    <Svg style={[StyleSheet.absoluteFill, { backgroundColor: "#ffffff" }]} width={width} height={height}>
      <Defs>
        {glows.map((g) => (
          <RadialGradient key={g.id} id={g.id} cx={g.cx * W} cy={g.cy * H} rx={g.rx * W} ry={g.ry * H} gradientUnits="userSpaceOnUse">
            {g.stops.map(([offset, o]) => (
              <Stop key={offset} offset={offset} stopColor={g.color} stopOpacity={o} />
            ))}
          </RadialGradient>
        ))}
        {/* 网页的 mask: closest-side 的椭圆, 35% 以内不透明, 往外淡出 */}
        <RadialGradient id="fade" cx={W / 2} cy={H / 2} rx={W / 2} ry={H / 2} gradientUnits="userSpaceOnUse">
          <Stop offset={0.35} stopColor="#fff" stopOpacity={1} />
          <Stop offset={1} stopColor="#fff" stopOpacity={0} />
        </RadialGradient>
        <Mask id="aura-mask" x={0} y={0} width={W} height={H} maskUnits="userSpaceOnUse">
          <Rect width={W} height={H} fill="url(#fade)" />
        </Mask>
      </Defs>
      <G transform={`translate(${x0} ${y0})`} opacity={opacity} mask="url(#aura-mask)">
        {glows.map((g) => (
          <Rect key={g.id} width={W} height={H} fill={`url(#${g.id})`} />
        ))}
      </G>
    </Svg>
  );
}
