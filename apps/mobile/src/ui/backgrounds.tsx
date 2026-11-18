/**
 * 两种背景 (设计稿定下来的):
 *   AuraBackground  开屏和欢迎页: 网页弹窗的光晕 (globals.css 的 aura) 逆时针转 90 度铺满整屏.
 *                   粉在右上, 紫和蓝两大团, 左下一点点黄, 互相交融. 配方照搬, 只换了坐标方向
 *   AppBackground   App 里其他页面: 浅灰, 左边中段和右下角很淡的紫
 * 用 react-native-svg 的径向渐变画 (React Native 的样式没有 radial-gradient).
 */

import { StyleSheet, useWindowDimensions } from "react-native";
import Svg, { Defs, G, LinearGradient, Mask, RadialGradient, Rect, Stop } from "react-native-svg";
import { ui } from "@/theme";

type Glow = { id: string; color: string; cx: number; cy: number; rx: number; ry: number; stops: [number, number][] };

/** 网页 aura 的一个渐变: 中心是原色, 一半处剩 45%, 边缘透明 */
const WEB_STOPS: [number, number][] = [[0, 1], [0.5, 0.45], [1, 0]];

function Glows({ glows, width, height }: { glows: Glow[]; width: number; height: number }) {
  return (
    <>
      <Defs>
        {glows.map((g) => (
          <RadialGradient key={g.id} id={g.id} cx={g.cx * width} cy={g.cy * height} rx={g.rx * width} ry={g.ry * height} gradientUnits="userSpaceOnUse">
            {g.stops.map(([offset, opacity]) => (
              <Stop key={offset} offset={offset} stopColor={g.color} stopOpacity={opacity} />
            ))}
          </RadialGradient>
        ))}
      </Defs>
      {glows.map((g) => (
        <Rect key={g.id} width={width} height={height} fill={`url(#${g.id})`} />
      ))}
    </>
  );
}

export function AuraBackground() {
  const { width, height } = useWindowDimensions();
  // 光晕的框比屏幕大 (网页的 scale 1.35, 这里按设计稿再放大到约 1.76), 中心对齐
  const W = width * 1.76, H = height * 1.76, x0 = (width - W) / 2, y0 = (height - H) / 2;
  // 从下往上画: 蓝, 紫, 粉, 黄 (网页的写法里写在前面的在上面)
  const glows: Glow[] = [
    { id: "sky", color: ui.aura.sky, cx: 0.7, cy: 0.68, rx: 0.8, ry: 0.8, stops: WEB_STOPS },
    { id: "lilac", color: ui.aura.lilac, cx: 0.34, cy: 0.32, rx: 0.8, ry: 0.8, stops: WEB_STOPS },
    { id: "pink", color: ui.aura.pink, cx: 0.78, cy: 0.22, rx: 0.36, ry: 0.32, stops: WEB_STOPS },
    { id: "butter", color: ui.aura.butter, cx: 0.22, cy: 0.8, rx: 0.3, ry: 0.24, stops: [[0, 0.75], [0.4, 0.3], [1, 0]] },
  ];
  return (
    <Svg style={[StyleSheet.absoluteFill, { backgroundColor: "#ffffff" }]} width={width} height={height}>
      <Defs>
        {/* 网页的 mask: closest-side 的椭圆, 35% 以内不透明, 往外淡出 */}
        <RadialGradient id="fade" cx={W / 2} cy={H / 2} rx={W / 2} ry={H / 2} gradientUnits="userSpaceOnUse">
          <Stop offset={0.35} stopColor="#fff" stopOpacity={1} />
          <Stop offset={1} stopColor="#fff" stopOpacity={0} />
        </RadialGradient>
        <Mask id="aura-mask" x={0} y={0} width={W} height={H} maskUnits="userSpaceOnUse">
          <Rect width={W} height={H} fill="url(#fade)" />
        </Mask>
      </Defs>
      <G transform={`translate(${x0} ${y0})`} opacity={0.6} mask="url(#aura-mask)">
        <Glows glows={glows} width={W} height={H} />
      </G>
    </Svg>
  );
}

export function AppBackground() {
  const { width, height } = useWindowDimensions();
  const glows: Glow[] = [
    { id: "left", color: ui.aura.lilac, cx: 0, cy: 0.42, rx: 0.7, ry: 0.26, stops: [[0, 0.32], [1, 0]] },
    { id: "bottom", color: ui.aura.lilac, cx: 0.82, cy: 0.96, rx: 0.9, ry: 0.34, stops: [[0, 0.38], [1, 0]] },
  ];
  return (
    <Svg style={StyleSheet.absoluteFill} width={width} height={height}>
      <Defs>
        <LinearGradient id="base" x1="0" y1="0" x2="0" y2="1">
          <Stop offset={0} stopColor="#f5f4f7" />
          <Stop offset={1} stopColor="#f2f0f6" />
        </LinearGradient>
      </Defs>
      <Rect width={width} height={height} fill="url(#base)" />
      <Glows glows={glows} width={width} height={height} />
    </Svg>
  );
}
