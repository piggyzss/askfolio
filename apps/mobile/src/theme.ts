/**
 * 手机端的视觉基础: 「学习笔记本 + Folio」(2026-11-19 定稿, 规则见 .claude/skills/askfolio-ui-style/SKILL.md 的 12.5,
 * 设计稿在 apps/mobile/design/). 颜色值尽量来自 @askfolio/tokens (和网页 globals.css 一致, 有测试比对).
 *
 *   - 底色是暖白纸, 卡片是白底细边框的「索引卡」(左上角伸出一个小标签), 不用光晕和磨砂玻璃
 *   - 标题 Figtree 400 + 紧字距, 下面一行灰色副标题; 日期 / 概况用等宽小字
 *   - 一页只有一块彩色 (Learn 的紫色题卡); 其余强调用黑色胶囊按钮, 每页最多一个
 */

import { colors, type Palette } from "@askfolio/tokens";
import { useColorScheme } from "react-native";

export function useColors(): Palette {
  return useColorScheme() === "dark" ? colors.dark : colors.light;
}

const L = colors.light;

export const ui = {
  paper: "#f5f4f1", // 页面底色
  card: "#ffffff",
  line: "#e9e7e2", // 卡片边框, 分隔线
  ink: "#16151a", // 标题, 正文, 黑色按钮
  graphite: "#6e6c75", // 说明
  soft: "#a3a0aa", // 灰色副标题, 更淡的小字
  off: "#c4c1c9", // 没选中的标签栏图标
  track: "#e6e3dd", // 进度条没走到的部分
  brand: L.brand,
  ok: L.ok,
  danger: L.danger,
  // Learn 的紫色题卡: 最前面一张品牌紫, 后面两张越来越浅
  deck: { front: L.brand, middle: "#9d91ec", back: "#c9c1f6" },
  // 提问卡 (欢迎页) 的便利贴黄
  note: { bg: "#fff8d6", line: "#f3e7a8" },
  // 索引卡左上角小标签 / 小文档的颜色: 插画色 (实心) 和兑白的浅色 (标签)
  art: { lilac: L.artLilac, butter: L.artButter, peach: L.artPeach, mint: L.artMint, sky: L.artSky, coral: L.artCoral },
  tab: { lilac: "#ece8fd", butter: "#fff1b8", peach: "#ffe9e1", mint: "#e1f6ea", sky: "#e3effd" },
  // 每节的掌握度 (网页 Learn 同一套含义): 金 = 掌握, 绿 = 熟悉, 蓝 = 在学, 橙 = 待巩固, 灰 = 没开始
  state: { star: "#f2c94c", familiar: "#86dcae", learning: "#94c3f5", review: "#ffb39a", new: "#e6e3dd" },
  cite: { bg: "#ece8fd", fg: L.brand },
} as const;

/** 和网页同一套字体: 英文和数字 Figtree, 等宽 Source Code Pro (expo-google-fonts 打包进 App); 中文落到系统字体 */
export const font = {
  regular: "Figtree_400Regular",
  medium: "Figtree_500Medium",
  mono: "SourceCodePro_500Medium",
} as const;

/** 柔和的投影 (React Native 0.76+ 的 boxShadow, iOS 和安卓都支持) */
export const shadow = {
  card: "0 16px 30px -20px rgba(30, 25, 50, 0.35)",
  deck: "0 18px 34px -16px rgba(80, 60, 190, 0.55)",
  float: "0 14px 30px -18px rgba(30, 25, 50, 0.3)",
} as const;

export { fonts, radius } from "@askfolio/tokens";
