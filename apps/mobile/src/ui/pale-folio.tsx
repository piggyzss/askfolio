/**
 * 淡色的 Folio: 和网页 Folio 的 tone="pale" 一样 (apps/web/src/components/illustrations/parts.tsx):
 * 身体是 40% 的插画色混进卡片底色, 折角深一点 (65%), 眼睛、腮红、嘴保持原样. 放在白卡上的大块装饰里用 (知识库卡片).
 * 插画生成的那一套 (art/web-art.json) 只有原色的, 淡色的在这里按同样的形状画.
 */

import Svg, { Circle, Ellipse, Path } from "react-native-svg";
import { mix, ui } from "@/theme";
import type { FolioColor } from "@/art/art";

export function PaleFolio({ color, size, mood = "happy" }: { color: FolioColor; size: number; mood?: "happy" | "calm" }) {
  const base = ui.art[color];
  const body = mix(base, ui.card, 0.4);
  const fold = mix(base, ui.card, 0.65);
  const ink = ui.art.ink;
  return (
    <Svg width={size} height={(size * 100) / 84} viewBox="0 0 84 100">
      <Ellipse cx={42} cy={98} rx={26} ry={3} fill={ink} opacity={0.06} />
      <Path d="M16 4H54L76 26V84Q76 92 68 92H16Q8 92 8 84V12Q8 4 16 4Z" fill={body} />
      <Path d="M54 4V18Q54 26 62 26H76Z" fill={fold} />
      <Circle cx={23} cy={60} r={4.5} fill={ui.art.peach} opacity={0.85} />
      <Circle cx={61} cy={60} r={4.5} fill={ui.art.peach} opacity={0.85} />
      {[32, 52].map((cx) => (
        <Ellipse key={cx} cx={cx} cy={49} rx={3.8} ry={5} fill={ink} />
      ))}
      <Circle cx={33.3} cy={46.8} r={1.3} fill="#fff" />
      <Circle cx={53.3} cy={46.8} r={1.3} fill="#fff" />
      {mood === "calm" ? (
        <Path d="M37 62H47" stroke={ink} strokeWidth={3} strokeLinecap="round" fill="none" />
      ) : (
        <Path d="M36 60Q42 66 48 60" stroke={ink} strokeWidth={3} strokeLinecap="round" fill="none" />
      )}
    </Svg>
  );
}
