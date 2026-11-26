/**
 * 彩色方块上的颜色 (深色模式定稿 D2, 见 docs/product/design-log.md 2026-11-24):
 * 彩色方块两种模式下都是同一块明亮的粉彩 (tint 混进浅色的纸里, 不叠在深色底上: 叠上去会发灰发闷),
 * 所以方块上的东西也一律用浅色模式的颜色: 深色的字, 墨黑的主按钮, 插画里白色的纸.
 *
 *   onTile        方块上用的那一组颜色 (浅色模式的值); 浅色模式下和 ui 一样
 *   <OnTile>      标出「这一块是彩色方块」: Tile 自己会加, 其他用 tint() 上色的块 (题型小图标, 自评的三块...) 自己包一层
 *   useOnTile()   文字 (T)、按钮 (Button)、插画 (Art) 用它决定取 ui 还是 onTile
 */

import { colors } from "@askfolio/tokens";
import { createContext, type ReactNode, useContext } from "react";
import { alpha, alphas } from "@/theme";

const L = colors.light;

export const onTile = {
  ink: L.ink,
  graphite: L.graphite,
  soft: L.soft,
  sub: alpha(L.ink, alphas[60]), // 方块上的说明文字
  fill: L.primary, // 方块上的主按钮: 墨黑胶囊
  onFill: L.onFill,
  card: L.surface, // 方块上半透明的白 (小胶囊, 小圆钮)
  brand: L.brand,
  ok: L.ok,
  warn: L.warn,
  paper: L.canvas, // tint 混色用的「纸」
  artPaper: L.artPaper,
  artRule: L.artRule,
  progressNew: L.progressNew, // 分段进度条上「没开始」那几段: 深色模式的是深灰, 压在亮色方块上太重
} as const;

const OnTileContext = createContext(false);

export function OnTile({ children }: { children: ReactNode }) {
  return <OnTileContext.Provider value>{children}</OnTileContext.Provider>;
}

export function useOnTile(): boolean {
  return useContext(OnTileContext);
}
