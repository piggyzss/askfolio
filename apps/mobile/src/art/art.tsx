/**
 * 网页的插画, 在手机上原样画出来. 数据由 scripts/gen-art.mjs 从网页组件生成 (web-art.json), 不在这里改形状和颜色.
 *
 * active: 0 → 1 的动画值. 网页悬停时会动的零件跟着它动 (同样的动作):
 *   lift   往上抽出 d 个单位 (上传的那张纸, 学习的题卡, 文件夹里的纸)
 *   eye    Folio 的眼睛略睁大 (纵向 1.1 倍)
 *   mouth  Folio 的嘴放大 1.25 倍
 * 不传 active: 静止的插画.
 */

import { Animated } from "react-native";
import Svg, { Circle, Ellipse, G, Path, Rect, Text as SvgText } from "react-native-svg";
import data from "./web-art.json";
import { colors } from "@askfolio/tokens";
import { ui } from "@/theme";
import { useOnTile } from "@/ui/on-tile";

type Motion = { k: "lift"; d: number } | { k: "eye" } | { k: "mouth" };
type Attrs = Record<string, string | number | Motion | undefined> & { m?: Motion };
type Node = [string, Attrs, (Node | string)[]];

const ART = data as unknown as Record<string, Node>;
export type ArtName = keyof typeof data;

const AnimatedG = Animated.createAnimatedComponent(G);

/** 0 → 1 的动画值 (可以是插值出来的) */
export type Progress = Animated.Value | Animated.AnimatedInterpolation<number>;

const SHAPES = { path: Path, rect: Rect, circle: Circle, ellipse: Ellipse } as const;

// 插画数据是按浅色生成的 (web-art.json): 跟着主题变的只有「纸」和纸上的横线, 画的时候换成当前主题的颜色
// (插画的粉彩色两种模式都一样, 不用换). 画在彩色方块上的不换: 方块两种模式都是浅色的粉彩, 纸还是白的 (ui/on-tile.tsx)
const THEMED: Record<string, string> = { [colors.light.artPaper]: ui.art.paper, [colors.light.artRule]: ui.art.rule };
function themed<A extends { fill?: unknown; stroke?: unknown }>(attrs: A, swap: boolean): A {
  if (!swap || (attrs.fill === undefined && attrs.stroke === undefined)) return attrs;
  const to = (c: unknown) => (typeof c === "string" && c in THEMED ? THEMED[c] : c);
  return { ...attrs, fill: to(attrs.fill), stroke: to(attrs.stroke) };
}

/** 零件自己的中心 (眼睛, 嘴按自己的中心放大, 和网页的 transform-box: fill-box 一样) */
function centerOf(node: Node): { x: number; y: number } {
  const [tag, a, children] = node;
  if (tag === "ellipse" || tag === "circle") return { x: Number(a.cx), y: Number(a.cy) };
  if (tag === "path") {
    const nums = String(a.d).match(/-?\d+(\.\d+)?/g)?.map(Number) ?? [];
    const xs = nums.filter((_, i) => i % 2 === 0), ys = nums.filter((_, i) => i % 2 === 1);
    return { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
  }
  const first = children.find((c): c is Node => typeof c !== "string");
  return first ? centerOf(first) : { x: 0, y: 0 };
}

function render(node: Node | string, key: number | string, swap: boolean, active?: Progress): React.ReactNode {
  if (typeof node === "string") return node;
  const [tag, { m, ...raw }, children] = node;
  const attrs = themed(raw, swap);
  const kids = children.map((c, i) => render(c, i, swap, active));
  let el: React.ReactNode;
  if (tag === "g") el = <G key={key} {...attrs}>{kids}</G>;
  else if (tag === "text") el = <SvgText key={key} {...attrs}>{kids}</SvgText>;
  else {
    const Shape = SHAPES[tag as keyof typeof SHAPES];
    el = Shape ? <Shape key={key} {...attrs} /> : null;
  }
  if (!m || !active) return el;
  const p = active as Animated.Value; // 两种动画值都有 interpolate, 类型上合不起来
  if (m.k === "lift") {
    return <AnimatedG key={key} translateY={p.interpolate({ inputRange: [0, 1], outputRange: [0, -m.d] })}>{el}</AnimatedG>;
  }
  const { x, y } = centerOf(node);
  const scale = p.interpolate({ inputRange: [0, 1], outputRange: [1, m.k === "eye" ? 1.1 : 1.25] });
  return m.k === "eye" ? (
    <AnimatedG key={key} originX={x} originY={y} scaleY={scale}>{el}</AnimatedG>
  ) : (
    <AnimatedG key={key} originX={x} originY={y} scale={scale}>{el}</AnimatedG>
  );
}

export function Art({ name, width, active }: { name: ArtName; width: number; active?: Progress }) {
  const swap = !useOnTile();
  const [, { viewBox }, children] = ART[name];
  const [, , w, h] = String(viewBox).split(" ").map(Number);
  return (
    <Svg width={width} height={(width * h) / w} viewBox={String(viewBox)} style={{ overflow: "visible" }}>
      {children.map((c, i) => render(c, i, swap, active))}
    </Svg>
  );
}

/**
 * 同一份插画, 但不带外层的 <Svg>, 只画里面的零件: 拼进别的大图里用 (介绍页 / 开屏的 Folio), 坐标就是这份插画自己的 viewBox.
 * Folio 只有网页插画这一份, 手机端都从它生成, 不另画.
 */
export function ArtGroup({ name }: { name: ArtName }) {
  const swap = !useOnTile();
  return <G>{ART[name][2].map((c, i) => render(c, i, swap))}</G>;
}

export type FolioColor = "lilac" | "butter" | "peach" | "mint" | "sky";
export type FolioMood = "happy" | "wow" | "calm" | "sad";
export const folio = (color: FolioColor, mood: FolioMood) => `folio_${color}_${mood}` as ArtName;
export const folder = (color: FolioColor, count: number) => `folder_${color}_${Math.min(count, 3)}` as ArtName;
export type FolioRole = "student" | "worker" | "explorer";
export const roleFolio = (role: FolioRole, mood: "happy" | "wow") => `role_${role}_${mood}` as ArtName;
