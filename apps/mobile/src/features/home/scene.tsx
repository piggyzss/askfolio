/**
 * 学习首页顶部的插画 (设计稿 v7 定下来的): 云, 纸飞机和它飞过的虚线, 一摞书 (黄 / 蓝 / 紫) 上坐着网页的 Folio,
 * 旁边两张飘着的纸和一个薄荷绿的白勾气泡, 几颗星和小圆点, 下面两层山坡 (蜜桃粉 / 丁香紫).
 * 按 390 宽的设计稿画, 屏幕宽度不同时等比缩放. 颜色都是插画色 (@askfolio/tokens).
 */

import { View } from "react-native";
import Svg, { Defs, G, LinearGradient, Path, Rect, Stop } from "react-native-svg";
import { Art, folio } from "@/art/art";
import { ui } from "@/theme";

const STAR = "M0-1C.12-.22.22-.12 1 0 .22.12.12.22 0 1-.12.22-.22.12-1 0-.22-.12-.12-.22 0-1Z";
const CLOUD = "M18 56Q2 56 4 42Q6 30 20 32Q22 14 42 14Q56 14 62 26Q70 8 90 12Q110 16 106 36Q118 38 116 48Q114 56 102 56Z";
const mix = (hex: string, p: number) => {
  // hex 兑白: p = 原色占比
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return "#" + c.map((v) => Math.round(v * p + 255 * (1 - p)).toString(16).padStart(2, "0")).join("");
};

function Cloud({ x, y, w, o = 1, id }: { x: number; y: number; w: number; o?: number; id: string }) {
  return (
    <G transform={`translate(${x} ${y}) scale(${w / 120})`} opacity={o}>
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <Stop offset={0} stopColor="#ffffff" />
          <Stop offset={1} stopColor="#ede8ff" />
        </LinearGradient>
      </Defs>
      <Path d={CLOUD} fill={`url(#${id})`} />
    </G>
  );
}

function Book({ x, y, w, h, color, rot, id }: { x: number; y: number; w: number; h: number; color: string; rot: number; id: string }) {
  return (
    <G transform={`translate(${x} ${y}) rotate(${rot} ${w / 2} ${h / 2})`}>
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <Stop offset={0} stopColor={mix(color, 0.45)} />
          <Stop offset={1} stopColor={color} />
        </LinearGradient>
      </Defs>
      <Rect width={w} height={h} rx={5} fill={`url(#${id})`} />
      <Rect x={6} y={h * 0.2} width={w - 12} height={h * 0.6} rx={2} fill="#fffdf8" />
      {[0.35, 0.5, 0.65].map((t) => (
        <Rect key={t} x={10} y={h * t} width={w - 20} height={1.2} fill="#e8e2d6" />
      ))}
      <Rect x={w * 0.14} width={7} height={h} fill="#ffffff" opacity={0.35} />
    </G>
  );
}

function Paper({ x, y, w, rot, stripe }: { x: number; y: number; w: number; rot: number; stripe: string }) {
  return (
    <G transform={`translate(${x} ${y}) rotate(${rot} ${w / 2} ${w * 0.625}) scale(${w / 40})`}>
      <Rect x={1} y={1} width={38} height={48} rx={6} fill="#fff" stroke={ui.hair} strokeWidth={1.5} />
      <Rect x={8} y={9} width={16} height={5} rx={2.5} fill={stripe} />
      <Rect x={8} y={20} width={24} height={3} rx={1.5} fill={ui.hair} />
      <Rect x={8} y={27} width={24} height={3} rx={1.5} fill={ui.hair} />
      <Rect x={8} y={34} width={14} height={3} rx={1.5} fill={ui.hair} />
    </G>
  );
}

export function HomeScene({ width }: { width: number }) {
  const k = width / 390;
  const star = (x: number, y: number, r: number, c: string) => <Path key={`s${x}${y}`} d={STAR} fill={c} transform={`translate(${x} ${y}) scale(${r})`} />;
  const dot = (x: number, y: number, r: number, c: string) => <Rect key={`d${x}${y}`} x={x - r} y={y - r} width={r * 2} height={r * 2} rx={r} fill={c} />;
  return (
    <View pointerEvents="none" style={{ position: "absolute", left: 0, top: 0, width, height: 400 * k }}>
      <Svg width={width} height={400 * k} viewBox="0 0 390 400">
        <Defs>
          <LinearGradient id="hill2" x1="0" y1="0" x2="0" y2="1">
            <Stop offset={0} stopColor="#ffd7c6" />
            <Stop offset={1} stopColor="#fff0e8" />
          </LinearGradient>
          <LinearGradient id="hill" x1="0" y1="0" x2="0" y2="1">
            <Stop offset={0} stopColor="#c9bdf8" />
            <Stop offset={1} stopColor="#e8e1ff" />
          </LinearGradient>
        </Defs>
        <Cloud id="c1" x={-30} y={118} w={150} />
        <Cloud id="c2" x={250} y={160} w={120} o={0.95} />
        <Cloud id="c3" x={150} y={70} w={70} o={0.8} />
        <Cloud id="c4" x={300} y={96} w={54} o={0.7} />
        {/* 山坡 */}
        <G transform="translate(0 260)">
          <Path d="M0 70Q90 30 200 62T390 50V140H0Z" fill="url(#hill2)" />
          <Path d="M0 96Q120 60 230 92T390 86V140H0Z" fill="url(#hill)" />
        </G>
        {/* 纸飞机和它飞过的虚线 */}
        <Path d="M32 200Q68 160 108 180T144 158" stroke="#fff" strokeWidth={2} strokeDasharray="3 6" fill="none" strokeLinecap="round" />
        <G transform="translate(132 132) rotate(-18 20 15)">
          <Path d="M2 14 38 2 26 28 18 18Z" fill="#fff" />
          <Path d="M18 18 38 2 26 28Z" fill="#e7e1fb" />
        </G>
        {/* 飘着的两张纸 */}
        <Paper x={228} y={176} w={30} rot={-16} stripe={ui.art.sky} />
        <Paper x={206} y={236} w={24} rot={12} stripe={ui.art.peach} />
        {/* 一摞书: 黄 / 蓝 / 紫 (插画色) */}
        <Book id="b1" x={278} y={266} w={104} h={22} color={ui.art.butter} rot={-2} />
        <Book id="b2" x={273} y={290} w={114} h={24} color={ui.art.sky} rot={1.5} />
        <Book id="b3" x={281} y={316} w={98} h={22} color={ui.art.lilac} rot={-1} />
        {/* 薄荷绿的白勾气泡 */}
        <G transform="translate(338 178) scale(0.8)">
          <Path d="M8 0h24a8 8 0 0 1 8 8v12a8 8 0 0 1-8 8H16l-8 8 1-8a8 8 0 0 1-9-8V8a8 8 0 0 1 8-8z" fill={ui.art.mint} />
          <Path d="M12 14l5 5 11-11" fill="none" stroke="#fff" strokeWidth={3.4} strokeLinecap="round" strokeLinejoin="round" />
        </G>
        {star(176, 120, 10, ui.art.butter)}
        {star(352, 140, 7, ui.art.coral)}
        {star(220, 236, 6, "#fff")}
        {star(248, 92, 5, ui.art.lilac)}
        {dot(206, 196, 3, ui.art.sky)}
        {dot(356, 238, 3.5, ui.art.mint)}
        {dot(116, 236, 2.5, ui.art.peach)}
      </Svg>
      {/* 坐在书上的 Folio (网页原样) */}
      <View style={{ position: "absolute", left: 300 * k, top: 196 * k }}>
        <Art name={folio("lilac", "happy")} width={58 * k} />
      </View>
    </View>
  );
}
