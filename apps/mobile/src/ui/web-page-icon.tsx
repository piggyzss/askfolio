/**
 * 「从网页导入」的图标: 浏览器窗口 (顶栏两个小圆点) 里一个向下的箭头 = 把网页存进来.
 * Feather 里没有这个形状, 照 Feather 的画法自己画 (24 的画布, 线宽 2, 圆头圆角); 和网页的 WebPageIcon (components/ui/icons.tsx) 同一个形状.
 */

import Svg, { Path, Rect } from "react-native-svg";
import { iconSize, ui } from "@/theme";

export function WebPageIcon({ size = iconSize[20], color = ui.ink }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <Rect x="2" y="3" width="20" height="18" rx="3" />
      <Path d="M2 8h20M5.5 5.5h.01M8.5 5.5h.01M12 11v6M9 14l3 3 3-3" />
    </Svg>
  );
}
