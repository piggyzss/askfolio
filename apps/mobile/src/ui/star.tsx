/**
 * 星星 (额度) 和「已掌握」的奖章. 形状在 @askfolio/core/star-art (网页同一份).
 *   StarArt    大号插画, 带表情 (开心 / 惊喜 / 睡着): 介绍、抽屉、里程碑、用完时
 *   StarGlyph  小号 (跟着数字): 没有表情, 外面一圈深黄, 在白底和奶油黄底上都立得住
 *   Medal      「已掌握」: 淡紫缎带 + 金色圆章里一个对勾. 星星只表示额度, 奖章只表示学会了, 两个不长得像
 */

import { BIG_STAR, MEDAL, SMALL_STAR, STAR_FACES, type StarMood } from "@askfolio/core/star-art";
import { Text, View } from "react-native";
import Svg, { Circle, Ellipse, G, Path } from "react-native-svg";
import { font, space, typo, ui } from "@/theme";

const FACE_FILL = { ink: ui.art.ink, white: "#ffffff", cheek: ui.art.peach } as const;

export function StarArt({ size, mood = "happy", face = true, tilt = 0 }: { size: number; mood?: StarMood; face?: boolean; tilt?: number }) {
  const h = BIG_STAR.highlight;
  const s = BIG_STAR.shadow;
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" style={{ transform: [{ rotate: `${tilt}deg` }], overflow: "visible" }}>
      <Ellipse cx={s.cx} cy={s.cy} rx={s.rx} ry={s.ry} fill={ui.art.ink} opacity={s.opacity} />
      <Path d={BIG_STAR.body} fill={ui.art.star} />
      <Path d={BIG_STAR.shade} fill={ui.art.starShade} opacity={BIG_STAR.shadeOpacity} />
      <Ellipse cx={h.cx} cy={h.cy} rx={h.rx} ry={h.ry} fill="#ffffff" opacity={h.opacity} transform={`rotate(${h.rotate} ${h.cx} ${h.cy})`} />
      {face && (
        <G>
          {STAR_FACES[mood].map((p, i) =>
            p.kind === "ellipse" ? (
              <Ellipse key={i} cx={p.cx} cy={p.cy} rx={p.rx} ry={p.ry} fill={FACE_FILL[p.fill]} />
            ) : (
              <Path key={i} d={p.d} stroke={ui.art.ink} strokeWidth={p.width} fill="none" strokeLinecap="round" />
            ),
          )}
        </G>
      )}
    </Svg>
  );
}

export function StarGlyph({ size = 16 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" pointerEvents="none">
      <Path d={SMALL_STAR.edge} fill={ui.art.starEdge} />
      <Path d={SMALL_STAR.body} fill={ui.art.star} />
      <Path d={SMALL_STAR.shade} fill={ui.art.starShade} />
    </Svg>
  );
}

export function Medal({ size = 14 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" pointerEvents="none">
      <Path d={MEDAL.ribbonLeft} fill={ui.art.lilac} />
      <Path d={MEDAL.ribbonRight} fill={ui.art.lilacDeep} />
      <Circle {...MEDAL.outer} fill={ui.art.starShade} />
      <Circle {...MEDAL.inner} fill={ui.art.star} />
      <Path d={MEDAL.check} stroke={ui.stateText.star} strokeWidth={1.9} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** 按钮上标的「花几颗」: 「4 ★」, 放在按钮文字后面 (Button 的 icon). color 跟按钮的字色 */
export function StarCost({ n, color }: { n: number; color: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space[0.5] }}>
      <Text style={{ ...typo[13], fontFamily: font.mono, color }}>{n}</Text>
      <StarGlyph size={14} />
    </View>
  );
}
