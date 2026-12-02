/**
 * 加油包 (定稿 G1 + K2, docs/ideas/platform/stars.md): 从星星方块的「加油包 ›」、星星抽屉、用完时的抽屉进来.
 *
 *   上半截品牌紫: 右上角关闭, 「加油包」小字 + 大字「一阵子用得多，就加一包」+「现在有 n 颗」胶囊,
 *                 右下角一堆星星 (中间一颗惊喜脸)
 *   纸色面板滑上来: 每包一行 (★ + 等宽数量 + 名字 / 省多少 · 用途 + 淡紫价格小胶囊);
 *                 推荐那包整行淡紫底 + 紫框 +「最划算」
 *   底下一行小字: 买的不过期 · 送的先用 · 通过 App Store 购买
 *
 * 购买: 点价格弹出苹果的付款框 (features/stars/iap.ts); 买成了弹一句「加了 350 颗星星」. 价格用 App Store 给的本地价格,
 * 取不到 (没联网、还没在 App Store Connect 建好商品) 先显示美元初稿 (@askfolio/core/stars 的 STAR_PACKS).
 * 这台设备上买不了 (安卓、网页预览、没打进新模块的旧包): 点价格说「下一个版本上线」.
 */

import { packSaving, spendable, STAR_PACKS, type StarPack } from "@askfolio/core/stars";
import { useEffect, useState } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { errorText } from "@/api/error-text";
import { buy as buyPack, canBuy, loadPrices, onPurchase } from "@/features/stars/iap";
import { useStars } from "@/features/stars/store";
import { useT } from "@/i18n";
import { alpha, alphas, border, font, pressedOpacity, radius, space, typo, ui } from "@/theme";
import { listCard, Sparkle, tint } from "@/ui/blocks";
import { RoundButton } from "@/ui/round-button";
import { StarArt, StarGlyph } from "@/ui/star";
import { T } from "@/ui/text";

const WHITE = "#ffffff";

export default function Packs() {
  const s = useT().stars.packs;
  const insets = useSafeAreaInsets();
  const balance = useStars();
  const t = useT();
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [buying, setBuying] = useState<string | null>(null);
  useEffect(() => {
    void loadPrices().then(setPrices);
    return onPurchase((e) => {
      setBuying(null);
      if (e.kind === "added") Alert.alert(s.title, s.added(e.stars));
      else if (e.kind === "failed") Alert.alert(s.title, errorText(e.error, t));
    });
  }, [s, t]);
  const buy = (pack: StarPack) => {
    if (!canBuy()) return Alert.alert(s.title, s.soon);
    setBuying(pack.productId);
    buyPack(pack.productId).catch((error: unknown) => {
      setBuying(null);
      Alert.alert(s.title, errorText(error, t));
    });
  };

  return (
    <View style={{ flex: 1, backgroundColor: ui.brand }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1 }} bounces={false}>
        {/* 品牌紫的头部 */}
        <View style={{ paddingTop: insets.top + space[4], paddingHorizontal: space[5], paddingBottom: space[10], minHeight: 300 }}>
          <View style={{ alignItems: "flex-end" }}>
            <RoundButton icon="x" label={useT().ui.close} tone="glass" />
          </View>
          <T variant="small" color={alpha(WHITE, alphas[75])} style={{ marginTop: space[2], ...typo[12] }}>{s.title}</T>
          <Text style={{ marginTop: space[2], ...typo[30], fontFamily: font.medium, color: WHITE, letterSpacing: -0.5 }}>{s.headline}</Text>
          {balance && (
            <View style={{ marginTop: space[4], alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: space[1.5], paddingHorizontal: space[3], paddingVertical: space[1.5], borderRadius: radius.pill, backgroundColor: alpha(WHITE, alphas[20]) }}>
              <StarGlyph size={14} />
              <T variant="small" color={WHITE} style={{ ...typo[13] }}>{s.balance(spendable(balance))}</T>
            </View>
          )}
          {/* 一堆星星: 中间一颗惊喜脸, 两边两颗没表情的 */}
          <View pointerEvents="none" style={{ position: "absolute", right: space[3], bottom: -6, width: 170, height: 140 }}>
            <View style={{ position: "absolute", left: 0, bottom: 8 }}><StarArt size={70} face={false} tilt={-14} /></View>
            <View style={{ position: "absolute", right: 0, bottom: 10 }}><StarArt size={64} face={false} tilt={16} /></View>
            <View style={{ position: "absolute", left: 34, bottom: 22 }}><StarArt size={104} mood="wow" tilt={6} /></View>
          </View>
          <View pointerEvents="none" style={{ position: "absolute", top: insets.top + 90, right: 150 }}><Sparkle color="butter" size={14} /></View>
          <View pointerEvents="none" style={{ position: "absolute", top: insets.top + 130, right: 40 }}><Sparkle color="sky" size={10} /></View>
        </View>

        {/* 纸色面板 */}
        <View style={{ flex: 1, marginTop: -space[6], borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, backgroundColor: ui.paper, paddingHorizontal: space[5], paddingTop: space[6], paddingBottom: insets.bottom + space[6], gap: space[3] }}>
          {STAR_PACKS.map((p) => {
            const item = s.items[p.key];
            const saving = packSaving(p);
            return (
              <Pressable
                key={p.key}
                accessibilityRole="button"
                accessibilityLabel={`${item.name} ${p.stars} $${p.usd}`}
                disabled={buying !== null}
                onPress={() => buy(p)}
                style={({ pressed }) => [
                  listCard,
                  {
                    minHeight: 68,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: space[3],
                    paddingHorizontal: space[4],
                    paddingVertical: space[3],
                    opacity: pressed ? pressedOpacity : 1,
                  },
                  p.best && { backgroundColor: tint("lilac", 0.3), borderWidth: border.strong, borderColor: ui.brand },
                ]}
              >
                <StarGlyph size={20} />
                <Text style={{ width: 52, ...typo[22], fontFamily: font.mono, color: ui.ink }}>{p.stars}</Text>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: space[1.5] }}>
                    <T variant="body" style={{ fontFamily: font.medium }}>{item.name}</T>
                    {p.best && (
                      <View style={{ paddingHorizontal: space[1.5], paddingVertical: space[0.5], borderRadius: radius.pill, backgroundColor: ui.brand }}>
                        <Text style={{ ...typo[11], fontFamily: font.medium, color: WHITE }}>{s.best}</Text>
                      </View>
                    )}
                  </View>
                  <T variant="small" numberOfLines={2} style={{ marginTop: space[0.5], ...typo[12] }}>
                    {saving > 0 ? <Text style={{ color: ui.brand }}>{`${s.save(saving)} · `}</Text> : null}
                    {item.use}
                  </T>
                </View>
                <View style={{ minWidth: 72, alignItems: "center", paddingHorizontal: space[3], paddingVertical: space[2], borderRadius: radius.pill, backgroundColor: p.best ? ui.card : alpha(ui.brand, alphas[12]) }}>
                  {buying === p.productId ? (
                    <ActivityIndicator size="small" color={ui.brand} />
                  ) : (
                    <Text style={{ ...typo[15], fontFamily: font.medium, color: ui.brand }}>{prices[p.productId] ?? `$${p.usd}`}</Text>
                  )}
                </View>
              </Pressable>
            );
          })}
          <T variant="small" style={{ marginTop: space[3], textAlign: "center", ...typo[12] }}>{s.notes.join(" · ")}</T>
        </View>
      </ScrollView>
    </View>
  );
}
