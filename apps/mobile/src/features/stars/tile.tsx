/**
 * 「我的」最上面的星星方块 (定稿 B2 + E1, docs/ideas/platform/stars.md):
 *
 *   ┌───────────────────────────────────┐  ☆ ← 开心的大星星从右上角探出方块
 *   │ 今天的星星                        │
 *   │ 14 / 20                           │
 *   │ ██████████████░░░░░░  品牌紫实心条 (不带滑块), 没走到的一段白色半透明
 *   │ 0 点回满 · 还有 6 小时             │
 *   │ ───────────────────────────────── │
 *   │ ★ 奖励 50 · 购买 120 · 不过期  加油包 › │
 *   └───────────────────────────────────┘
 *
 * 点方块上半截打开星星抽屉; 点「加油包 ›」直接去加油包.
 */

import { type StarBalance, untilRefill } from "@askfolio/core/stars";
import { Feather } from "@expo/vector-icons";
import { Pressable, Text, View } from "react-native";
import { useT } from "@/i18n";
import { alpha, alphas, border, font, iconSize, pressedOpacity, radius, space, typo } from "@/theme";
import { Sparkle, Tile } from "@/ui/blocks";
import { onTile } from "@/ui/on-tile";
import { T } from "@/ui/text";
import { StarArt, StarGlyph } from "@/ui/star";

export function StarTile({ balance, onOpen, onPacks }: { balance: StarBalance; onOpen: () => void; onPacks: () => void }) {
  const s = useT().stars;
  const share = balance.daily_limit > 0 ? balance.daily_left / balance.daily_limit : 0;
  const { hours } = untilRefill(balance.resets_at);
  return (
    <View>
      <Tile color="butter" padding={18}>
        {/* 上半截点了打开抽屉; 下面一行的「加油包」是单独的按钮 (不套在另一个按钮里) */}
        <Pressable accessibilityRole="button" accessibilityLabel={`${s.tile.eyebrow} ${balance.daily_left} ${s.tile.of(balance.daily_limit)}`} onPress={onOpen} style={({ pressed }) => ({ opacity: pressed ? pressedOpacity : 1 })}>
        <T variant="small" color={onTile.sub} style={{ ...typo[12] }}>{s.tile.eyebrow}</T>
        <Text style={{ marginTop: space[1], ...typo[46], fontFamily: font.mono, color: onTile.ink, letterSpacing: -1 }}>
          {balance.daily_left}
          <Text style={{ ...typo[18], color: alpha(onTile.ink, alphas[45]) }}>{` ${s.tile.of(balance.daily_limit)}`}</Text>
        </Text>
        <View style={{ marginTop: space[3], width: "58%", height: 8, borderRadius: radius.pill, backgroundColor: alpha(onTile.card, alphas[75]), overflow: "hidden" }}>
          <View style={{ width: `${Math.round(share * 100)}%`, height: "100%", borderRadius: radius.pill, backgroundColor: onTile.brand }} />
        </View>
        <T variant="small" color={onTile.sub} style={{ marginTop: space[2], ...typo[12] }}>{s.tile.refill(hours)}</T>
        </Pressable>
        <View style={{ marginTop: space[4], paddingTop: space[3], borderTopWidth: border.hair, borderColor: alpha(onTile.ink, alphas[8]), flexDirection: "row", alignItems: "center", gap: space[2] }}>
          <StarGlyph size={16} />
          <T variant="body" color={onTile.ink} style={{ flex: 1, ...typo[13] }} numberOfLines={1}>
            {s.tile.kept(balance.rewarded, balance.bought)}
            <Text style={{ color: onTile.sub }}>{` · ${s.tile.keptNote}`}</Text>
          </T>
          <Pressable accessibilityRole="button" onPress={onPacks} hitSlop={8} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: space[0.5], opacity: pressed ? pressedOpacity : 1 })}>
            <T variant="body" color={onTile.ink} style={{ ...typo[13], fontFamily: font.medium }}>{s.tile.packs}</T>
            <Feather name="chevron-right" size={iconSize[14]} color={onTile.ink} />
          </Pressable>
        </View>
      </Tile>
      {/* 探出方块的星星: 放在方块外面一层, 不被方块的圆角裁掉 */}
      <View pointerEvents="none" style={{ position: "absolute", top: -14, right: -6 }}>
        <StarArt size={118} tilt={12} />
      </View>
      <View pointerEvents="none" style={{ position: "absolute", top: 18, right: 118 }}>
        <Sparkle color="lilac" size={12} />
      </View>
    </View>
  );
}
