/**
 * 星星快用完时右上角的小胶囊 (定稿 N2b, design-drafts/out/v8/N2-lighter.png): 四个标签页都在同一个位置.
 *
 *     ☆╭──────────╮
 *      │ 还剩 3 颗 │   暖白底 + 淡金边 + 深金色字; 一颗带表情的星星从左边探出来 (和「我的」里星星方块同一个手法)
 *      ╰──────────╯   用完了: 星星睡着, 写「明天回满」
 *
 * 平时不显示: 剩下的不够练一轮 (少于 costs.learn 颗) 才出现. 点了打开星星抽屉 (用完时就是「星星在休息」).
 */

import { spendable } from "@askfolio/core/stars";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useT } from "@/i18n";
import { border, font, pressedOpacity, radius, space, typo, ui } from "@/theme";
import { StarArt } from "@/ui/star";
import { StarSheet } from "./sheet";
import { useStars } from "./store";

export function StarsTopChip() {
  const s = useT().stars;
  const balance = useStars();
  const [open, setOpen] = useState(false);
  if (!balance) return null;
  const left = spendable(balance);
  const show = left < balance.costs.learn;
  return (
    <>
      {show && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={left > 0 ? s.chip.left(left) : s.chip.out}
          onPress={() => setOpen(true)}
          hitSlop={6}
          style={({ pressed }) => ({ marginLeft: space[2], opacity: pressed ? pressedOpacity : 1 })}
        >
          <View style={{ height: 28, justifyContent: "center", paddingLeft: space[8], paddingRight: space[3], borderRadius: radius.pill, backgroundColor: ui.starChip.bg, borderWidth: border.hair, borderColor: ui.starChip.line }}>
            <Text style={{ ...typo[13], fontFamily: font.medium, color: ui.starChip.text }}>{left > 0 ? s.chip.left(left) : s.chip.out}</Text>
          </View>
          <View pointerEvents="none" style={{ position: "absolute", left: -12, top: -9 }}>
            <StarArt size={38} mood={left > 0 ? "happy" : "sleep"} tilt={-12} />
          </View>
        </Pressable>
      )}
      <StarSheet
        open={open}
        onClose={() => setOpen(false)}
        balance={balance}
        onPacks={() => {
          setOpen(false);
          router.push("/packs");
        }}
      />
    </>
  );
}
