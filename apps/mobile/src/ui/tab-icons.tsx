/**
 * 标签栏的四个图标 (自己画的一套, 设计稿 apps/mobile/design/tab-icons.png):
 * 粗线条 (2.2) + 圆头圆角, 每个图标点一处品牌紫. 选中: 墨色 + 紫; 没选中: 整个浅灰 (紫也变灰).
 *   learn    一叠歪着的题卡, 前面那张上一条紫色的字
 *   ask      闭合的圆气泡, 右上角外面一颗紫色小星
 *   library  两本立着的书 + 一本斜靠着, 中间那本夹着紫色书签
 *   me       Folio 的脸 (折角的文档), 紫色的笑
 * 欢迎页的三张卡也用这几个图标.
 */

import Svg, { Circle, G, Path, Rect } from "react-native-svg";
import { ui } from "@/theme";

export type TabName = "learn" | "ask" | "library" | "me";

export function TabIcon({ name, active = true, size = 30, color, accent, fill = ui.paper }: {
  name: TabName;
  active?: boolean;
  size?: number;
  /** 线条颜色 (默认: 选中墨色, 没选中浅灰) */
  color?: string;
  /** 那一处紫色 (默认品牌紫, 没选中时跟线条一样灰) */
  accent?: string;
  /** 前面那张题卡挡住后面那张用的底色 (= 图标所在的背景) */
  fill?: string;
}) {
  const stroke = color ?? (active ? ui.ink : ui.off);
  const ac = accent ?? (active ? ui.brand : ui.off);
  const line = { fill: "none", stroke, strokeWidth: 2.2, strokeLinecap: "round", strokeLinejoin: "round" } as const;
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32">
      {name === "learn" && (
        <G>
          <Path d="M12.6 4.6l10 1.7a3 3 0 0 1 2.4 3.5l-2.7 15" {...line} />
          <Rect x={5.5} y={9} width={13} height={18} rx={3.2} transform="rotate(-10 12 18)" {...line} fill={fill} />
          <Path d="M9.4 15.6l4.8-.9" {...line} stroke={ac} />
        </G>
      )}
      {name === "ask" && (
        <G>
          <Path d="M15.6 5.4c5.8 0 10.5 4.3 10.5 9.9s-4.7 9.9-10.5 9.9c-1.4 0-2.7-.2-3.9-.7L7 26.6l.9-4.6C6.1 20.3 5 18 5 15.3c0-5.6 4.8-9.9 10.6-9.9z" {...line} />
          <Path d="M27.4 1.6l.95 2.25 2.25.95-2.25.95-.95 2.25-.95-2.25-2.25-.95 2.25-.95z" fill={ac} />
          <Path d="M11.2 15.4h6" {...line} stroke={ac} />
        </G>
      )}
      {name === "library" && (
        <G>
          <Rect x={4.8} y={8.5} width={6} height={18} rx={2} {...line} />
          <Rect x={12.8} y={5.5} width={6} height={21} rx={2} {...line} />
          <Rect x={20.3} y={8.8} width={5.6} height={17.5} rx={2} transform="rotate(-14 23.1 17.5)" {...line} />
          <Path d="M15.8 9.5v4" {...line} stroke={ac} />
        </G>
      )}
      {name === "me" && (
        <G>
          <Path d="M8 4.8h10.3l6.7 6.7v13.2a2.6 2.6 0 0 1-2.6 2.6H8a2.6 2.6 0 0 1-2.6-2.6V7.4A2.6 2.6 0 0 1 8 4.8z" {...line} />
          <Path d="M18.3 5v4.6a2 2 0 0 0 2 2h4.5" {...line} />
          <Circle cx={11.6} cy={16.2} r={1.25} fill={stroke} />
          <Circle cx={17.6} cy={16.2} r={1.25} fill={stroke} />
          <Path d="M11.8 20.6c1.7 1.4 3.9 1.4 5.6 0" {...line} stroke={ac} />
        </G>
      )}
    </Svg>
  );
}
