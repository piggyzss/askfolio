/**
 * 第一次见到星星 (定稿 I): 开着 features.stars、这台手机还没看过时, 在标签页上弹一次.
 *   Folio 和开心的星星站在一起 (奶油黄圆底) →「免费额度换成星星了」+ 一句话
 *   → 三行 (每天送 20 颗 / 怎么花 / 达成里程碑还能多拿 +20) →「知道了」
 * 看过记在本机 (STARS_INTRO_KEY), 换手机会再看一次: 没关系, 只是一张介绍.
 */

import { Feather } from "@expo/vector-icons";
import { type ComponentProps, useEffect, useState } from "react";
import { ScrollView, useWindowDimensions, View } from "react-native";
import { loadSetting, saveSetting } from "@/auth/storage";
import { Art, type FolioColor } from "@/art/art";
import { useT } from "@/i18n";
import { border, font, iconSize, radius, space, typo, ui } from "@/theme";
import { Button } from "@/ui/button";
import { listCard, Sparkle, tint } from "@/ui/blocks";
import { onTile } from "@/ui/on-tile";
import { Sheet } from "@/ui/sheet";
import { StarArt } from "@/ui/star";
import { T } from "@/ui/text";
import { Reward } from "./sheet";
import { useStars } from "./store";

const STARS_INTRO_KEY = "stars-intro-seen";

export function StarsIntro() {
  const s = useT().stars.intro;
  const balance = useStars();
  const [open, setOpen] = useState(false);
  const { height: screenH } = useWindowDimensions();
  useEffect(() => {
    if (!balance) return;
    let live = true;
    void loadSetting(STARS_INTRO_KEY).then((seen) => live && !seen && setOpen(true));
    return () => {
      live = false;
    };
  }, [balance]);
  if (!balance) return null;
  const close = () => {
    setOpen(false);
    void saveSetting(STARS_INTRO_KEY, "1");
  };
  const c = balance.costs;
  const rows: { icon: ComponentProps<typeof Feather>["name"]; color: FolioColor; title: string; note: string; reward?: number }[] = [
    { icon: "sun", color: "butter", title: s.daily(balance.daily_limit), note: s.dailyNote },
    { icon: "message-circle", color: "sky", title: s.spend(c.ask, c.learn), note: s.spendNote(c.photo) },
    { icon: "flag", color: "mint", title: s.earn, note: s.earnNote, reward: balance.rewards.answers[0]?.stars },
  ];
  return (
    <Sheet open={open} onClose={close}>
      {/* 小屏手机上比抽屉高: 能滚, 「知道了」才点得到 */}
      <ScrollView bounces={false} showsVerticalScrollIndicator={false} style={{ maxHeight: screenH * 0.75 - 64 }}>
      <View style={{ alignItems: "center" }}>
        <View style={{ width: 220, height: 170, alignItems: "center", justifyContent: "center" }}>
          <View style={{ position: "absolute", width: 210, height: 150, borderRadius: radius.pill, backgroundColor: tint("butter", 0.6) }} />
          {/* Folio 和星星挨着站: 星星压住 Folio 右边一点 */}
          <View style={{ width: 172, height: 128 }}>
            <View style={{ position: "absolute", left: 0, bottom: 0 }}>
              <Art name="folio_lilac_happy" width={104} />
            </View>
            <View style={{ position: "absolute", right: 0, bottom: -6 }}>
              <StarArt size={92} tilt={14} />
            </View>
          </View>
          <View style={{ position: "absolute", top: 10, left: 14 }}><Sparkle color="sky" size={14} /></View>
          <View style={{ position: "absolute", top: 18, right: 18 }}><Sparkle color="lilac" size={11} /></View>
          <View style={{ position: "absolute", bottom: 26, right: 8 }}><Sparkle color="mint" size={10} /></View>
        </View>
        <T variant="title" style={{ marginTop: space[4], textAlign: "center" }}>{s.title}</T>
        <T variant="small" style={{ marginTop: space[1.5], textAlign: "center", ...typo[15] }}>{s.body}</T>
      </View>
      <View style={[listCard, { marginTop: space[5] }]}>
        {rows.map((r, i) => (
          <View key={r.icon} style={{ flexDirection: "row", alignItems: "center", gap: space[3], paddingHorizontal: space[4], paddingVertical: space[3], borderTopWidth: i ? border.hair : 0, borderColor: ui.line }}>
            <View style={{ width: 40, height: 40, borderRadius: radius.md, backgroundColor: tint(r.color, 0.45), alignItems: "center", justifyContent: "center" }}>
              <Feather name={r.icon} size={iconSize[16]} color={onTile.ink} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <T variant="body" style={{ fontFamily: font.medium }}>{r.title}</T>
              <T variant="small" style={{ marginTop: space[0.5], ...typo[13] }}>{r.note}</T>
            </View>
            {r.reward ? <Reward n={r.reward} /> : null}
          </View>
        ))}
      </View>
      <View style={{ marginTop: space[5] }}>
        <Button label={s.ok} height={54} onPress={close} />
      </View>
      </ScrollView>
    </Sheet>
  );
}
