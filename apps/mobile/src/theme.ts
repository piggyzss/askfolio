/**
 * 手机端的视觉基础. 颜色值都来自 @askfolio/tokens (和网页 globals.css 一致, 有测试比对), 这里只起手机端用的名字.
 *
 * 和网页的区别 (设计稿定下来的, 见 docs/log/day17.md):
 *   - 字更细: 标题 400, 小字 300, 不用 600+; 正文颜色不用纯黑
 *   - 黑色只给最重要的按钮 (开始练习, 手机号登录); 其余强调用品牌紫, 次要的用淡紫底
 *   - 卡片是磨砂玻璃 (半透明白 + 背景模糊), 背景有颜色才透得出来
 */

import { colors, type Palette } from "@askfolio/tokens";
import { useColorScheme } from "react-native";

export function useColors(): Palette {
  return useColorScheme() === "dark" ? colors.dark : colors.light;
}

const L = colors.light;

export const ui = {
  text: "#24222b", // 标题, 正文: 比 ink 柔一点
  graphite: "#7a7782", // 说明
  soft: "#a3a0ab", // 更淡的小字
  hair: "#e6e5ea",
  brand: L.brand,
  brandWash: "#efedfb", // 品牌紫兑白 (约 10%): 「继续」, 选中的图标底
  ink: "#16151a", // 只给主按钮
  ok: L.ok,
  art: { lilac: L.artLilac, butter: L.artButter, peach: L.artPeach, mint: L.artMint, sky: L.artSky, coral: L.artCoral },
  // 五档软状态的颜色 (网页 Learn 的进度条同一套)
  state: { star: L.artButter, familiar: L.artMint, learning: L.artSky, review: L.artPeach, new: "#e2e1e8" },
  // 开屏 / 欢迎页的光晕: 网页弹窗 aura 的四个颜色, 粉换成浅粉
  aura: { lilac: L.lilac, sky: L.sky, butter: L.butter, pink: "#efcdea" },
} as const;

/** 字体: 英文和数字 Inter (expo-google-fonts 打包进 App); 中文落到系统字体 (iOS 苹方, 安卓思源黑体) */
export const font = { light: "Inter_300Light", regular: "Inter_400Regular", medium: "Inter_500Medium" } as const;

/** 柔和的投影 (React Native 0.76+ 的 boxShadow, iOS 和安卓都支持) */
export const shadow = {
  card: "0 16px 34px -22px rgba(60, 48, 140, 0.38)",
  soft: "0 10px 24px -18px rgba(20, 20, 30, 0.25)",
  button: "0 10px 22px -12px rgba(22, 21, 26, 0.5)",
} as const;

export { fonts, radius } from "@askfolio/tokens";
